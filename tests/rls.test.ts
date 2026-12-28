import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs'
import { join, relative } from 'node:path'
import { describe, expect, it } from 'vitest'

/**
 * Static contract tests for the Supabase schema. They guard the migration SQL
 * against accidental privilege or policy regressions; the behavioural checks
 * live in `supabase/tests/rls.sql`, which runs inside a rolled-back transaction
 * against a real Postgres database.
 */

const ROOT = process.cwd()

function read(rel: string): string {
  return readFileSync(join(ROOT, rel), 'utf8')
}

function stripComments(sql: string): string {
  return sql.replace(/--[^\n]*/g, '')
}

function norm(sql: string): string {
  return sql.replace(/\s+/g, ' ').trim()
}

const MIGRATION_1 = read('supabase/migrations/0001_foundation.sql')
const MIGRATION_2 = read('supabase/migrations/0002_import_guest_progress.sql')
const SQL_1 = norm(stripComments(MIGRATION_1))
const SQL_2 = norm(stripComments(MIGRATION_2))
const ALL_SQL = `${SQL_1}\n${SQL_2}`

const TABLES = [
  'profiles',
  'user_settings',
  'game_sessions',
  'game_progress',
  'legacy_imports',
  'achievements',
] as const

const GAME_IDS = [
  'wordle',
  'sudoku',
  'minesweeper',
  'signal',
  'dropfour',
  'echo',
  '2048',
  'blackjack',
  'verbal-memory',
  'number-memory',
  'visual-memory',
]

function statements(sql: string): string[] {
  return stripComments(sql)
    .split(';')
    .map((s) => norm(s))
    .filter(Boolean)
}

interface Policy {
  name: string
  table: string
  command: string
  role: string
  using: string | null
  check: string | null
  raw: string
}

function parsePolicies(sql: string): Policy[] {
  return statements(sql)
    .filter((s) => /^create policy\b/i.test(s))
    .map((raw) => {
      const head = /^create policy "?([A-Za-z0-9_]+)"? on (public\.[a-z_]+) for (\w+) to ([A-Za-z0-9_, ]+?)(?= (?:using|with check)\b)/i.exec(
        raw,
      )
      if (!head) throw new Error(`Unparseable policy: ${raw}`)
      const tail = raw.slice(head[0].length).trim()
      const usingIdx = tail.search(/\busing\s*\(/i)
      const checkIdx = tail.search(/\bwith check\s*\(/i)
      const readParens = (start: number): string => {
        const open = tail.indexOf('(', start)
        let depth = 0
        for (let i = open; i < tail.length; i += 1) {
          if (tail[i] === '(') depth += 1
          else if (tail[i] === ')') {
            depth -= 1
            if (depth === 0) return norm(tail.slice(open + 1, i))
          }
        }
        throw new Error(`Unbalanced policy expression: ${raw}`)
      }
      return {
        name: head[1]!,
        table: head[2]!,
        command: head[3]!.toLowerCase(),
        role: norm(head[4]!),
        using: usingIdx >= 0 ? readParens(usingIdx) : null,
        check: checkIdx >= 0 ? readParens(checkIdx) : null,
        raw,
      }
    })
}

function functionDef(sql: string, name: string): { params: string; header: string; body: string } {
  const pattern = new RegExp(
    `create or replace function public\\.${name}\\s*\\(([^)]*)\\)([\\s\\S]*?)\\$\\$([\\s\\S]*?)\\$\\$`,
    'i',
  )
  const match = pattern.exec(sql)
  if (!match) throw new Error(`Function ${name} not found`)
  return { params: norm(match[1]!), header: norm(match[2]!), body: norm(match[3]!) }
}

// ---------------------------------------------------------------------------
// Table definitions & RLS
// ---------------------------------------------------------------------------

describe('RLS enabled on every user-owned table', () => {
  it('creates exactly the expected user-owned tables', () => {
    const created = [...SQL_1.matchAll(/create table if not exists public\.([a-z_]+)/gi)].map((m) => m[1])
    expect(created.sort()).toEqual([...TABLES].sort())
  })

  it.each(TABLES)('enables row level security on public.%s', (table) => {
    expect(SQL_1).toMatch(new RegExp(`alter table public\\.${table} enable row level security`, 'i'))
  })

  it('never disables or bypasses row level security', () => {
    expect(ALL_SQL).not.toMatch(/disable row level security/i)
    expect(ALL_SQL).not.toMatch(/no force row level security/i)
    expect(ALL_SQL).not.toMatch(/\bbypassrls\b/i)
  })
})

describe('row level security policies', () => {
  const policies = parsePolicies(MIGRATION_1)

  const expected: Record<string, { command: string; column: string }[]> = {
    profiles: [
      { command: 'select', column: 'id' },
      { command: 'insert', column: 'id' },
      { command: 'update', column: 'id' },
    ],
    user_settings: [
      { command: 'select', column: 'user_id' },
      { command: 'insert', column: 'user_id' },
      { command: 'update', column: 'user_id' },
    ],
    game_sessions: [
      { command: 'select', column: 'user_id' },
      { command: 'insert', column: 'user_id' },
    ],
    game_progress: [{ command: 'select', column: 'user_id' }],
    legacy_imports: [{ command: 'select', column: 'user_id' }],
    achievements: [
      { command: 'select', column: 'user_id' },
      { command: 'insert', column: 'user_id' },
      { command: 'update', column: 'user_id' },
    ],
  }

  it('matches the full expected policy set (no extra or missing policies)', () => {
    const actual = policies
      .map((p) => `${p.table.replace('public.', '')}:${p.command}`)
      .sort()
    const wanted = Object.entries(expected)
      .flatMap(([table, entries]) => entries.map((e) => `${table}:${e.command}`))
      .sort()
    expect(actual).toEqual(wanted)
    expect(SQL_1.match(/create policy/gi)).toHaveLength(policies.length)
    expect(SQL_2).not.toMatch(/create policy/i)
  })

  it('only ever targets the authenticated role', () => {
    for (const policy of policies) {
      expect(policy.role, policy.name).toBe('authenticated')
      expect(policy.raw, policy.name).not.toMatch(/\bto\s+(?:anon|public|authenticated\s*,)/i)
    }
  })

  it('scopes every USING / WITH CHECK expression to auth.uid() = owner column', () => {
    for (const policy of policies) {
      const [table, entry] = (() => {
        const t = policy.table.replace('public.', '')
        const e = expected[t]?.find((item) => item.command === policy.command)
        if (!e) throw new Error(`Unexpected policy ${policy.name}`)
        return [t, e] as const
      })()

      expect(policy.name, policy.raw).toBe(`${table}_${policy.command}_own`)
      const ownerExpr = `(select auth.uid()) = ${entry.column}`

      if (policy.command === 'select') {
        expect(policy.using, policy.name).toBe(ownerExpr)
        expect(policy.check, policy.name).toBeNull()
      } else if (policy.command === 'insert') {
        expect(policy.using, policy.name).toBeNull()
        expect(policy.check, policy.name).toBe(ownerExpr)
      } else if (policy.command === 'update') {
        expect(policy.using, policy.name).toBe(ownerExpr)
        expect(policy.check, policy.name).toBe(ownerExpr)
      } else {
        throw new Error(`Unexpected command in ${policy.name}`)
      }
    }
  })

  it('never uses permissive catch-all policies or user-supplied identity', () => {
    for (const policy of policies) {
      const expression = policy.using ?? policy.check ?? ''
      expect(expression, policy.name).not.toMatch(/\btrue\b/i)
      expect(policy.raw, policy.name).not.toMatch(/current_setting|raw_user_meta_data/i)
      expect(expression, policy.name).toMatch(/^\(select auth\.uid\(\)\) = (id|user_id)$/)
      // Every check expression, when present, is the same owner predicate.
      if (policy.check) {
        expect(policy.check, policy.name).toMatch(/^\(select auth\.uid\(\)\) = (id|user_id)$/)
      }
    }
  })
})

// ---------------------------------------------------------------------------
// Table privileges
// ---------------------------------------------------------------------------

describe('table privileges follow least privilege', () => {
  const tableGrants = statements(MIGRATION_1).filter((s) => /^grant\b.+\bon table\b/i.test(s))
  const tableRevokes = statements(MIGRATION_1).filter((s) => /^revoke\b.+\bon table\b/i.test(s))

  it('revokes every table privilege from anon and authenticated before granting', () => {
    for (const table of TABLES) {
      expect(SQL_1).toContain(`revoke all on table public.${table} from anon, authenticated`)
    }
    expect(tableRevokes).toHaveLength(TABLES.length)
  })

  it('grants authenticated only the privileges each table needs', () => {
    const actual = Object.fromEntries(
      tableGrants.map((s) => {
        const m = /^grant ([a-z, ]+) on table public\.([a-z_]+) to ([a-z, ]+)$/i.exec(s)
        if (!m) throw new Error(`Unparseable grant: ${s}`)
        expect(m[3]!.trim()).toBe('authenticated')
        return [m[2]!, m[1]!.trim()]
      }),
    )
    expect(actual).toEqual({
      profiles: 'select, insert, update',
      user_settings: 'select, insert, update',
      game_sessions: 'select, insert',
      game_progress: 'select',
      legacy_imports: 'select',
      achievements: 'select, insert, update',
    })
    expect(tableGrants).toHaveLength(TABLES.length)
  })

  it('never grants delete, truncate, or table-wide privileges to clients', () => {
    expect(SQL_1).not.toMatch(/grant[^;]*\b(delete|truncate|references|trigger|all)\b[^;]*on table/i)
    expect(ALL_SQL).not.toMatch(/grant[^;]*on table[^;]*\banon\b/i)
    expect(ALL_SQL).not.toMatch(/grant[^;]*\b(all|delete|truncate)\b[^;]*on table/i)
  })

  it('keeps game_progress and legacy_imports read-only for clients', () => {
    for (const table of ['game_progress', 'legacy_imports']) {
      expect(SQL_1).not.toMatch(new RegExp(`grant[^;]*(insert|update|delete|all)[^;]*on table public\\.${table}`, 'i'))
      expect(SQL_1).not.toMatch(new RegExp(`grant[^;]*on table public\\.${table}[^;]*\\b(insert|update|delete|all)\\b`, 'i'))
      expect(SQL_2).not.toMatch(new RegExp(`grant[^;]*(insert|update|delete|all)[^;]*on table public\\.${table}`, 'i'))
    }
  })

  it('grants anon nothing on application tables', () => {
    expect(tableGrants.some((s) => /\banon\b/.test(s))).toBe(false)
    expect(tableRevokes.every((s) => /from anon, authenticated$/i.test(s))).toBe(true)
    const anonGrants = statements(ALL_SQL).filter((s) => /^grant\b/i.test(s) && /\banon\b/i.test(s))
    expect(anonGrants).toEqual([
      'grant execute on function public.is_username_available(text) to anon, authenticated',
    ])
  })
})

// ---------------------------------------------------------------------------
// Schema ownership & integrity
// ---------------------------------------------------------------------------

describe('ownership, defaults, and integrity constraints', () => {
  it('ties every row to auth.users and defaults ownership to auth.uid()', () => {
    expect(SQL_1).toMatch(/profiles \( id uuid primary key references auth\.users\(id\) on delete cascade/)
    for (const table of [
      'user_settings',
      'game_sessions',
      'game_progress',
      'legacy_imports',
      'achievements',
    ]) {
      expect(SQL_1).toMatch(
        new RegExp(
          `create table if not exists public\\.${table} \\( [^;]*?user_id uuid(?: not null)?(?: primary key)? default auth\\.uid\\(\\) references auth\\.users\\(id\\) on delete cascade`,
        ),
      )
    }
  })

  it('enforces one row per natural key, including one receipt per user and device', () => {
    expect(SQL_1).toContain('primary key (user_id, device_id)')
    expect(SQL_1).toContain('primary key (user_id, game_id)')
    expect(SQL_1).toContain('primary key (user_id, achievement_id)')
    expect(SQL_1).toContain('constraint game_sessions_client_unique unique (user_id, client_id)')
    expect(SQL_1).toContain('create unique index if not exists profiles_username_lower_key on public.profiles (lower(username))')
  })

  it('validates game identifiers, outcomes, modes, and numeric ranges on game_sessions', () => {
    for (const id of GAME_IDS) {
      expect(SQL_1).toContain(`'${id}'`)
    }
    for (const outcome of ['win', 'loss', 'draw', 'complete', 'score']) {
      expect(SQL_1).toMatch(new RegExp(`outcome in \\([^)]*'${outcome}'`))
    }
    for (const mode of ['daily', 'practice', 'campaign', 'endless', 'solo', 'free']) {
      expect(SQL_1).toMatch(new RegExp(`mode in \\([^)]*'${mode}'`))
    }
    expect(SQL_1).toContain('score is null or (score >= 0 and score <= 1000000000000)')
    expect(SQL_1).toContain('duration_ms is null or (duration_ms >= 0 and duration_ms <= 86400000)')
    expect(SQL_1).toContain("ended_at >= '2020-01-01T00:00:00Z' and ended_at <= '2100-01-01T00:00:00Z'")
    expect(SQL_1).toContain("jsonb_typeof(details) = 'object'")
  })

  it('constrains baseline and settings shapes with JSON checks', () => {
    expect(SQL_1).toContain("constraint user_settings_is_object check (jsonb_typeof(settings) = 'object')")
    for (const table of ['game_progress', 'legacy_imports']) {
      expect(SQL_1).toContain(
        `${table}_baseline_shape check ( jsonb_typeof(baseline) = 'object' and jsonb_typeof(baseline->'max') = 'object' and jsonb_typeof(baseline->'min') = 'object' and jsonb_typeof(baseline->'sum') = 'object' )`,
      )
    }
    expect(SQL_1).toContain("achievement_id ~ '^[a-z0-9_]{1,64}$'")
  })
})

// ---------------------------------------------------------------------------
// Functions: security definer, search_path, execute privileges
// ---------------------------------------------------------------------------

describe('database functions', () => {
  it('pins search_path and revokes default execute on every function', () => {
    const defs: { file: 'm1' | 'm2'; name: string; params: string; types: string; definer: boolean }[] = [
      { file: 'm1', name: 'set_updated_at', params: '', types: '', definer: false },
      { file: 'm1', name: 'is_username_available', params: 'candidate text', types: 'text', definer: true },
      { file: 'm1', name: 'handle_new_user', params: '', types: '', definer: true },
      { file: 'm2', name: 'is_valid_stat_baseline', params: 'p_baseline jsonb', types: 'jsonb', definer: false },
      { file: 'm2', name: 'merge_stat_baselines', params: 'p_existing jsonb, p_incoming jsonb', types: 'jsonb, jsonb', definer: false },
      {
        file: 'm2',
        name: 'import_guest_progress',
        params: 'p_device_id uuid, p_baseline_id uuid, p_games jsonb',
        types: 'uuid, uuid, jsonb',
        definer: true,
      },
    ]
    expect(ALL_SQL.match(/create or replace function/gi)).toHaveLength(defs.length)
    expect(SQL_1.match(/set search_path = ''/gi)).toHaveLength(3)
    expect(SQL_2.match(/set search_path = ''/gi)).toHaveLength(3)

    for (const def of defs) {
      const sql = def.file === 'm1' ? SQL_1 : SQL_2
      const defn = functionDef(sql, def.name)
      expect(defn.params, def.name).toBe(def.params)
      expect(defn.header, def.name).toMatch(/set search_path = ''/)
      if (def.definer) expect(defn.header, def.name).toMatch(/security definer/)
      else expect(defn.header, def.name).not.toMatch(/security definer/)
      expect(sql).toContain(
        `revoke all on function public.${def.name}(${def.types}) from public, anon, authenticated`,
      )
    }
  })

  it('never marks a policy helper as security invoker-defeating or grants execute broadly', () => {
    expect(SQL_1.match(/security definer/gi)).toHaveLength(2)
    expect(SQL_2.match(/security definer/gi)).toHaveLength(1)
    expect(ALL_SQL).not.toMatch(/security invoker/i)

    const executeGrants = statements(ALL_SQL).filter((s) => /^grant execute on function\b/i.test(s))
    expect(executeGrants.sort()).toEqual(
      [
        'grant execute on function public.import_guest_progress(uuid, uuid, jsonb) to authenticated',
        'grant execute on function public.is_username_available(text) to anon, authenticated',
      ].sort(),
    )
    expect(ALL_SQL).not.toMatch(/grant execute on function public\.(handle_new_user|set_updated_at|is_valid_stat_baseline|merge_stat_baselines)/i)
  })

  it('keeps handle_new_user and the username lookup safely scoped', () => {
    const handle = functionDef(SQL_1, 'handle_new_user')
    expect(handle.body).toContain('new.raw_user_meta_data')
    expect(handle.body).toContain('insert into public.profiles (id, username) values (new.id, v_raw)')
    expect(handle.body).toContain('insert into public.profiles (id, username) values (new.id, v_fallback)')
    expect(handle.body).toContain('insert into public.user_settings (user_id) values (new.id)')
    expect(SQL_1).toContain(
      'create trigger on_auth_user_created after insert on auth.users for each row execute function public.handle_new_user()',
    )

    const lookup = functionDef(SQL_1, 'is_username_available')
    expect(lookup.params).toBe('candidate text')
    expect(lookup.header).toMatch(/returns boolean.*language sql.*stable.*security definer/i)
    expect(lookup.body).toContain('select 1 from public.profiles p where lower(p.username) = lower(candidate)')
    expect(lookup.body).not.toMatch(/select\s+\*/i)
  })
})

// ---------------------------------------------------------------------------
// import_guest_progress RPC
// ---------------------------------------------------------------------------

describe('import_guest_progress RPC', () => {
  const fn = functionDef(SQL_2, 'import_guest_progress')

  it('derives identity from auth.uid() and accepts no client-supplied user id', () => {
    expect(fn.params).toBe('p_device_id uuid, p_baseline_id uuid, p_games jsonb')
    expect(MIGRATION_2).not.toMatch(/p_user_id|p_uid|user_id\s+uuid\s*[,)]/i)
    expect(fn.header).toMatch(/returns jsonb.*language plpgsql.*security definer.*set search_path = ''/i)
    expect(fn.body).toContain('v_uid uuid := auth.uid()')
    expect(fn.body).toContain("if v_uid is null then raise exception 'not_authenticated' using errcode = '42501'")
    expect(fn.body).toContain('insert into public.legacy_imports (user_id, device_id, baseline_id, baseline) values (v_uid, p_device_id, p_baseline_id, p_games)')
  })

  it('validates arguments and every game before writing any row', () => {
    expect(fn.body).toContain("if p_device_id is null or p_baseline_id is null then raise exception 'invalid_arguments' using errcode = '22023'")
    expect(fn.body).toContain("if p_games is null or jsonb_typeof(p_games) <> 'object' then raise exception 'invalid_games' using errcode = '22023'")
    expect(fn.body).toContain("if (select count(*) from jsonb_object_keys(p_games)) not between 1 and 11 then raise exception 'invalid_games' using errcode = '22023'")
    for (const id of GAME_IDS) {
      expect(fn.body).toContain(`'${id}'`)
    }
    const validationIdx = fn.body.indexOf('for v_game_id, v_incoming in select key, value from jsonb_each(p_games) loop')
    const receiptIdx = fn.body.indexOf('insert into public.legacy_imports')
    expect(validationIdx).toBeGreaterThan(-1)
    expect(receiptIdx).toBeGreaterThan(validationIdx)
    expect(fn.body).toContain('if not public.is_valid_stat_baseline(v_incoming) then raise exception \'invalid_games\' using errcode = \'22023\'')
  })

  it('claims the receipt first and is idempotent per (user_id, device_id)', () => {
    expect(fn.body).toContain('insert into public.legacy_imports (user_id, device_id, baseline_id, baseline) values (v_uid, p_device_id, p_baseline_id, p_games) on conflict (user_id, device_id) do nothing')
    expect(fn.body).toContain('if not found then select li.baseline_id into v_existing_baseline_id from public.legacy_imports li where li.user_id = v_uid and li.device_id = p_device_id')
    expect(fn.body).toContain("if v_existing_baseline_id = p_baseline_id then return jsonb_build_object( 'status', 'already_imported', 'baseline_id', v_existing_baseline_id )")
    expect(fn.body).toContain("raise exception 'baseline_mismatch' using errcode = 'VL002'")
  })

  it('merges aggregates atomically with greatest / least / sum', () => {
    expect(fn.body).toContain('insert into public.game_progress (user_id, game_id, baseline) values (v_uid, v_game_id, v_incoming)')
    expect(fn.body).toContain('on conflict (user_id, game_id) do update set baseline = public.merge_stat_baselines(public.game_progress.baseline, excluded.baseline), updated_at = now()')
    expect(fn.body).toContain("return jsonb_build_object( 'status', 'imported', 'baseline_id', p_baseline_id, 'games', to_jsonb(v_merged_games) )")

    const merge = functionDef(SQL_2, 'merge_stat_baselines')
    expect(merge.body).toContain("foreach v_op in array array['max', 'min', 'sum'] loop")
    expect(merge.body).toContain('v_res := greatest(v_old, v_new)')
    expect(merge.body).toContain('v_res := least(v_old, v_new)')
    expect(merge.body).toContain('v_res := coalesce(v_old, 0) + coalesce(v_new, 0)')
  })

  it('validates incoming baseline maps strictly', () => {
    const validate = functionDef(SQL_2, 'is_valid_stat_baseline')
    expect(validate.params).toBe('p_baseline jsonb')
    expect(validate.header).toMatch(/returns boolean.*language sql.*immutable.*set search_path = ''/i)
    expect(validate.body).toContain("when jsonb_typeof(p_baseline) is distinct from 'object' then false")
    expect(validate.body).toContain("when not (p_baseline ? 'max' and p_baseline ? 'min' and p_baseline ? 'sum') then false")
    expect(validate.body).toContain('when (select count(*) from jsonb_object_keys(p_baseline)) <> 3 then false')
    expect(validate.body).toContain("when (select count(*) from jsonb_object_keys(p_baseline -> 'max')) > 128 then false")
    expect(validate.body).toContain("where kv.k !~ '^[A-Za-z0-9_.]{1,64}$'")
    expect(validate.body).toContain("or jsonb_typeof(kv.v) <> 'number'")
    expect(validate.body).toContain("or (kv.v #>> '{}')::numeric < 0")
    expect(validate.body).toContain("or (kv.v #>> '{}')::numeric > 1000000000000000")
    expect(validate.body).toContain('else not exists')
  })
})

// ---------------------------------------------------------------------------
// Client bundle hygiene
// ---------------------------------------------------------------------------

function collectSourceFiles(dir: string): string[] {
  const out: string[] = []
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry)
    const stat = statSync(full)
    if (stat.isDirectory()) {
      if (entry === 'node_modules' || entry === '.next') continue
      out.push(...collectSourceFiles(full))
    } else if (/\.(ts|tsx|js|jsx|mjs)$/.test(entry)) {
      out.push(full)
    }
  }
  return out
}

describe('client code and environment hygiene', () => {
  it('never references service-role or secret Supabase keys in app code', () => {
    const roots = ['app', 'components', 'lib', 'games']
    const files = roots.flatMap((dir) => collectSourceFiles(join(ROOT, dir)))
    const extra = ['proxy.ts', 'next.config.mjs'].map((f) => join(ROOT, f)).filter((f) => existsSync(f))
    const all = [...files, ...extra]
    expect(all.length).toBeGreaterThan(20)

    const offenders = all
      .filter((file) => {
        const text = readFileSync(file, 'utf8')
        return /SERVICE_ROLE|service_role|SUPABASE_SECRET|sb_secret_|service-role/i.test(text)
      })
      .map((file) => relative(ROOT, file))
    expect(offenders).toEqual([])
  })

  it('reads only public NEXT_PUBLIC_* Supabase settings in shared config', () => {
    const config = read('lib/supabase/config.ts')
    expect(config).toContain('NEXT_PUBLIC_SUPABASE_URL')
    expect(config).toContain('NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY')
    expect(config).not.toMatch(/process\.env\.[A-Z_]*(SECRET|SERVICE)/)
    expect(config).not.toMatch(/NEXT_PUBLIC_[A-Z_]*(SECRET|SERVICE)/)
  })

  it('documents required environment variables in .env.example with no secrets', () => {
    const example = read('.env.example')
    expect(example).toMatch(/NEXT_PUBLIC_SUPABASE_URL=/)
    expect(example).toMatch(/NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=/)
    expect(example).toMatch(/NEXT_PUBLIC_SITE_URL=/)
    expect(example).not.toMatch(/SERVICE_ROLE|sb_secret_|SUPABASE_SECRET/)
  })

  it('ignores local environment files in version control', () => {
    const ignore = read('.gitignore')
    expect(ignore).toMatch(/^\.env\*$/m)
    expect(ignore).toMatch(/^!\.env\.example$/m)
  })
})
