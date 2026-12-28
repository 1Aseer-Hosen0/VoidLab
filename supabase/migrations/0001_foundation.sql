-- VoidLab foundation schema.
-- Safe to re-run: every object is created conditionally / replaced.
--
-- Tables:
--   profiles        public display name tied 1:1 to auth.users
--   game_sessions   append-only ledger of finished rounds (client-generated UUIDs)
--   game_progress   merged frozen legacy aggregates per user + game (written by RPC only)
--   legacy_imports  one receipt per (user, device) that imported legacy aggregates
--   user_settings   per-user preferences (sync_enabled, ...)
--   achievements    deterministically unlocked achievements

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------------------
-- Shared trigger helpers
-- ---------------------------------------------------------------------------

create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

revoke all on function public.set_updated_at() from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- profiles
-- ---------------------------------------------------------------------------

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  username text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint profiles_username_format check (username ~ '^[A-Za-z0-9_]{3,20}$')
);

create unique index if not exists profiles_username_lower_key
  on public.profiles (lower(username));

drop trigger if exists profiles_set_updated_at on public.profiles;
create trigger profiles_set_updated_at
  before update on public.profiles
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- user_settings
-- ---------------------------------------------------------------------------

create table if not exists public.user_settings (
  user_id uuid primary key default auth.uid() references auth.users(id) on delete cascade,
  settings jsonb not null default '{"sync_enabled": true}'::jsonb,
  updated_at timestamptz not null default now(),
  constraint user_settings_is_object check (jsonb_typeof(settings) = 'object')
);

drop trigger if exists user_settings_set_updated_at on public.user_settings;
create trigger user_settings_set_updated_at
  before update on public.user_settings
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- game_sessions
-- ---------------------------------------------------------------------------

create table if not exists public.game_sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  client_id uuid not null,
  game_id text not null,
  outcome text not null,
  mode text not null,
  score numeric,
  duration_ms integer,
  ended_at timestamptz not null,
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  constraint game_sessions_client_unique unique (user_id, client_id),
  constraint game_sessions_game_id_valid check (
    game_id in (
      'wordle', 'sudoku', 'minesweeper', 'signal', 'dropfour', 'echo',
      '2048', 'blackjack', 'verbal-memory', 'number-memory', 'visual-memory'
    )
  ),
  constraint game_sessions_outcome_valid check (
    outcome in ('win', 'loss', 'draw', 'complete', 'score')
  ),
  constraint game_sessions_mode_valid check (
    mode in ('daily', 'practice', 'campaign', 'endless', 'solo', 'free')
  ),
  constraint game_sessions_score_valid check (score is null or (score >= 0 and score <= 1000000000000)),
  constraint game_sessions_duration_valid check (duration_ms is null or (duration_ms >= 0 and duration_ms <= 86400000)),
  constraint game_sessions_ended_at_valid check (ended_at >= '2020-01-01T00:00:00Z' and ended_at <= '2100-01-01T00:00:00Z'),
  constraint game_sessions_details_object check (jsonb_typeof(details) = 'object')
);

create index if not exists game_sessions_user_ended_idx
  on public.game_sessions (user_id, ended_at desc);
create index if not exists game_sessions_user_game_ended_idx
  on public.game_sessions (user_id, game_id, ended_at desc);

-- ---------------------------------------------------------------------------
-- game_progress (legacy baseline aggregates; written only by import RPC)
-- ---------------------------------------------------------------------------

create table if not exists public.game_progress (
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  game_id text not null,
  baseline jsonb not null default '{"max":{},"min":{},"sum":{}}'::jsonb,
  updated_at timestamptz not null default now(),
  primary key (user_id, game_id),
  constraint game_progress_game_id_valid check (
    game_id in (
      'wordle', 'sudoku', 'minesweeper', 'signal', 'dropfour', 'echo',
      '2048', 'blackjack', 'verbal-memory', 'number-memory', 'visual-memory'
    )
  ),
  constraint game_progress_baseline_shape check (
    jsonb_typeof(baseline) = 'object'
    and jsonb_typeof(baseline->'max') = 'object'
    and jsonb_typeof(baseline->'min') = 'object'
    and jsonb_typeof(baseline->'sum') = 'object'
  )
);

drop trigger if exists game_progress_set_updated_at on public.game_progress;
create trigger game_progress_set_updated_at
  before update on public.game_progress
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- legacy_imports (receipt per user + device; written only by import RPC)
-- ---------------------------------------------------------------------------

create table if not exists public.legacy_imports (
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  device_id uuid not null,
  baseline_id uuid not null,
  baseline jsonb not null,
  imported_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (user_id, device_id),
  constraint legacy_imports_baseline_shape check (
    jsonb_typeof(baseline) = 'object'
    and jsonb_typeof(baseline->'max') = 'object'
    and jsonb_typeof(baseline->'min') = 'object'
    and jsonb_typeof(baseline->'sum') = 'object'
  )
);

drop trigger if exists legacy_imports_set_updated_at on public.legacy_imports;
create trigger legacy_imports_set_updated_at
  before update on public.legacy_imports
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- achievements
-- ---------------------------------------------------------------------------

create table if not exists public.achievements (
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  achievement_id text not null,
  unlocked_at timestamptz not null default now(),
  progress jsonb not null default '{}'::jsonb,
  primary key (user_id, achievement_id),
  constraint achievements_id_format check (achievement_id ~ '^[a-z0-9_]{1,64}$'),
  constraint achievements_progress_object check (jsonb_typeof(progress) = 'object')
);

-- ---------------------------------------------------------------------------
-- Row Level Security: every user-owned row is reachable only by its owner.
-- auth.uid() is wrapped in a scalar subquery so Postgres can cache it per row.
-- ---------------------------------------------------------------------------

alter table public.profiles enable row level security;
alter table public.user_settings enable row level security;
alter table public.game_sessions enable row level security;
alter table public.game_progress enable row level security;
alter table public.legacy_imports enable row level security;
alter table public.achievements enable row level security;

drop policy if exists "profiles_select_own" on public.profiles;
create policy "profiles_select_own" on public.profiles
  for select to authenticated
  using ((select auth.uid()) = id);

drop policy if exists "profiles_insert_own" on public.profiles;
create policy "profiles_insert_own" on public.profiles
  for insert to authenticated
  with check ((select auth.uid()) = id);

drop policy if exists "profiles_update_own" on public.profiles;
create policy "profiles_update_own" on public.profiles
  for update to authenticated
  using ((select auth.uid()) = id)
  with check ((select auth.uid()) = id);

drop policy if exists "user_settings_select_own" on public.user_settings;
create policy "user_settings_select_own" on public.user_settings
  for select to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "user_settings_insert_own" on public.user_settings;
create policy "user_settings_insert_own" on public.user_settings
  for insert to authenticated
  with check ((select auth.uid()) = user_id);

drop policy if exists "user_settings_update_own" on public.user_settings;
create policy "user_settings_update_own" on public.user_settings
  for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

drop policy if exists "game_sessions_select_own" on public.game_sessions;
create policy "game_sessions_select_own" on public.game_sessions
  for select to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "game_sessions_insert_own" on public.game_sessions;
create policy "game_sessions_insert_own" on public.game_sessions
  for insert to authenticated
  with check ((select auth.uid()) = user_id);

drop policy if exists "game_progress_select_own" on public.game_progress;
create policy "game_progress_select_own" on public.game_progress
  for select to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "legacy_imports_select_own" on public.legacy_imports;
create policy "legacy_imports_select_own" on public.legacy_imports
  for select to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "achievements_select_own" on public.achievements;
create policy "achievements_select_own" on public.achievements
  for select to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "achievements_insert_own" on public.achievements;
create policy "achievements_insert_own" on public.achievements
  for insert to authenticated
  with check ((select auth.uid()) = user_id);

drop policy if exists "achievements_update_own" on public.achievements;
create policy "achievements_update_own" on public.achievements
  for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

-- ---------------------------------------------------------------------------
-- Table privileges: anon gets nothing; authenticated is constrained by RLS.
-- game_progress and legacy_imports are read-only for clients; writes happen
-- exclusively through the security-definer import function in 0002.
-- ---------------------------------------------------------------------------

revoke all on table public.profiles from anon, authenticated;
revoke all on table public.user_settings from anon, authenticated;
revoke all on table public.game_sessions from anon, authenticated;
revoke all on table public.game_progress from anon, authenticated;
revoke all on table public.legacy_imports from anon, authenticated;
revoke all on table public.achievements from anon, authenticated;

grant select, insert, update on table public.profiles to authenticated;
grant select, insert, update on table public.user_settings to authenticated;
grant select, insert on table public.game_sessions to authenticated;
grant select on table public.game_progress to authenticated;
grant select on table public.legacy_imports to authenticated;
grant select, insert, update on table public.achievements to authenticated;

-- ---------------------------------------------------------------------------
-- Username availability (security definer so it can see past RLS, returns
-- only a boolean and never exposes profile rows)
-- ---------------------------------------------------------------------------

create or replace function public.is_username_available(candidate text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select
    candidate is not null
    and candidate ~ '^[A-Za-z0-9_]{3,20}$'
    and not exists (
      select 1 from public.profiles p where lower(p.username) = lower(candidate)
    );
$$;

revoke all on function public.is_username_available(text) from public, anon, authenticated;
grant execute on function public.is_username_available(text) to anon, authenticated;

-- ---------------------------------------------------------------------------
-- New auth user -> profile + settings row
-- ---------------------------------------------------------------------------

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_raw text;
  v_username text;
  v_fallback text;
begin
  v_raw := new.raw_user_meta_data ->> 'username';
  v_fallback := 'player_' || substr(replace(new.id::text, '-', ''), 1, 13);

  if v_raw is not null and v_raw ~ '^[A-Za-z0-9_]{3,20}$' then
    -- A taken username must fail sign-up (no silent renaming); the app maps
    -- the unique violation to a friendly field error.
    insert into public.profiles (id, username) values (new.id, v_raw);
  else
    insert into public.profiles (id, username) values (new.id, v_fallback);
  end if;

  insert into public.user_settings (user_id) values (new.id)
  on conflict (user_id) do nothing;

  return new;
end;
$$;

revoke all on function public.handle_new_user() from public, anon, authenticated;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Backfill any accounts created before this migration ran.
insert into public.profiles (id, username)
select id, 'player_' || substr(replace(id::text, '-', ''), 1, 10)
from auth.users
on conflict (id) do nothing;

insert into public.user_settings (user_id)
select id from auth.users
on conflict (user_id) do nothing;
