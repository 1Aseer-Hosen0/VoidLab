-- VoidLab RLS, table-privilege, and import-RPC behaviour tests.
--
-- Applies the migrations in supabase/migrations first, then verifies:
--   * users only read / modify their own rows (profiles, settings, sessions,
--     achievements, progress, import receipts)
--   * mismatched ownership on inserts and updates is rejected
--   * game_progress and legacy_imports cannot be written by clients directly
--   * import_guest_progress derives identity from auth.uid(), is idempotent
--     per (user, device), rejects a mismatched baseline, validates payloads,
--     and merges aggregates with greatest / least / sum
--   * anon has no access to application tables or the import RPC
--
-- Run as a database owner / superuser (e.g. `postgres`) against a Supabase
-- database with both migrations applied:
--
--   psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f supabase/tests/rls.sql
--
-- or paste the whole file into the Supabase SQL editor (Run).
--
-- The script runs inside a single transaction and ends with ROLLBACK, so the
-- two throwaway auth users and all test rows are discarded. Every failed
-- assertion raises an exception with a `FAIL:` or `SETUP FAIL:` message.

begin;

-- ---------------------------------------------------------------------------
-- 0. Throwaway auth users. The on_auth_user_created trigger creates a profile
--    and a user_settings row for each of them.
-- ---------------------------------------------------------------------------

insert into auth.users (
  instance_id,
  id,
  aud,
  role,
  email,
  encrypted_password,
  email_confirmed_at,
  raw_app_meta_data,
  raw_user_meta_data,
  created_at,
  updated_at,
  confirmation_token,
  recovery_token,
  email_change_token_new,
  email_change
) values
  (
    '00000000-0000-0000-0000-000000000000',
    'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
    'authenticated',
    'authenticated',
    'rls_test_a@voidlab.test',
    '',
    now(),
    '{"provider":"email","providers":["email"]}'::jsonb,
    '{"username":"rls_tmp_a_9f3c"}'::jsonb,
    now(),
    now(),
    '',
    '',
    '',
    ''
  ),
  (
    '00000000-0000-0000-0000-000000000000',
    'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
    'authenticated',
    'authenticated',
    'rls_test_b@voidlab.test',
    '',
    now(),
    '{"provider":"email","providers":["email"]}'::jsonb,
    '{"username":"rls_tmp_b_9f3c"}'::jsonb,
    now(),
    now(),
    '',
    '',
    '',
    ''
  );

do $$
begin
  if (
    select count(*) from public.profiles
    where id in ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb')
  ) <> 2 then
    raise exception 'SETUP FAIL: on_auth_user_created did not create both profiles';
  end if;
  if (
    select count(*) from public.user_settings
    where user_id in ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb')
  ) <> 2 then
    raise exception 'SETUP FAIL: on_auth_user_created did not create both user_settings rows';
  end if;
end
$$;

-- Everything below runs as the PostgREST-style `authenticated` role with JWT
-- claims set with transaction-local set_config().
set local role authenticated;

-- Act as user A.
select
  set_config(
    'request.jwt.claims',
    '{"sub":"aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa","role":"authenticated"}',
    true
  ),
  set_config('request.jwt.claim.sub', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', true);

-- ---------------------------------------------------------------------------
-- 1. As user A: profiles and user_settings are own-row only
-- ---------------------------------------------------------------------------

do $$
declare
  v_a uuid := 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
  v_b uuid := 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
  v_other uuid := 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';
  v_rows integer;
begin
  -- Own profile is visible; nobody else's is.
  if (select count(*) from public.profiles) <> 1
     or not exists (select 1 from public.profiles where id = v_a) then
    raise exception 'FAIL: user A must see exactly their own profile';
  end if;
  if exists (select 1 from public.profiles where id = v_b) then
    raise exception 'FAIL: user A can read user B profile';
  end if;

  -- Own profile is updatable.
  update public.profiles set username = 'rls_tmp_a_renamed' where id = v_a;
  get diagnostics v_rows = row_count;
  if v_rows <> 1 then
    raise exception 'FAIL: user A could not update own profile (rows=%)', v_rows;
  end if;

  -- Another user's profile is invisible to UPDATE (0 rows affected).
  update public.profiles set username = 'hijacked_a' where id = v_b;
  get diagnostics v_rows = row_count;
  if v_rows <> 0 then
    raise exception 'FAIL: user A updated user B profile';
  end if;

  -- Inserting a profile for someone else fails the WITH CHECK policy.
  begin
    insert into public.profiles (id, username) values (v_other, 'forged_profile');
    raise exception 'FAIL: user A inserted a profile for another user';
  exception
    when insufficient_privilege then null;
  end;

  -- user_settings: same ownership rules.
  if (select count(*) from public.user_settings) <> 1
     or not exists (select 1 from public.user_settings where user_id = v_a) then
    raise exception 'FAIL: user A must see exactly their own settings row';
  end if;
  if exists (select 1 from public.user_settings where user_id = v_b) then
    raise exception 'FAIL: user A can read user B settings';
  end if;

  update public.user_settings
     set settings = jsonb_build_object('sync_enabled', false)
   where user_id = v_a;
  get diagnostics v_rows = row_count;
  if v_rows <> 1 then
    raise exception 'FAIL: user A could not update own settings';
  end if;

  update public.user_settings
     set settings = jsonb_build_object('sync_enabled', false)
   where user_id = v_b;
  get diagnostics v_rows = row_count;
  if v_rows <> 0 then
    raise exception 'FAIL: user A updated user B settings';
  end if;

  -- Reassigning one's own row to another user fails WITH CHECK.
  begin
    update public.user_settings set user_id = v_other where user_id = v_a;
    raise exception 'FAIL: user A moved own settings row to another user';
  exception
    when insufficient_privilege then null;
  end;

  begin
    insert into public.user_settings (user_id, settings)
    values (v_b, '{"sync_enabled":false}'::jsonb);
    raise exception 'FAIL: user A inserted settings for user B';
  exception
    when insufficient_privilege then null;
  end;
end
$$;

-- ---------------------------------------------------------------------------
-- 2. As user A: game_sessions are append-only and own-row only
-- ---------------------------------------------------------------------------

do $$
declare
  v_a uuid := 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
  v_b uuid := 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
  v_rows integer;
begin
  -- user_id defaults to auth.uid().
  insert into public.game_sessions
    (client_id, game_id, outcome, mode, score, duration_ms, ended_at, details)
  values
    ('00000000-0000-4000-8000-00000000a001', 'wordle', 'win', 'daily', null, 60000,
     '2026-05-01T12:00:00Z', '{"tries":3}'::jsonb);
  if (
    select user_id from public.game_sessions
    where client_id = '00000000-0000-4000-8000-00000000a001'
  ) <> v_a then
    raise exception 'FAIL: game_sessions.user_id was not defaulted from auth.uid()';
  end if;

  -- Explicitly naming one's own user id works.
  insert into public.game_sessions (user_id, client_id, game_id, outcome, mode, ended_at)
  values (v_a, '00000000-0000-4000-8000-00000000a002', '2048', 'score', 'endless',
          '2026-05-01T12:05:00Z');

  -- Claiming another user's identity is rejected by the INSERT policy.
  begin
    insert into public.game_sessions (user_id, client_id, game_id, outcome, mode, ended_at)
    values (v_b, '00000000-0000-4000-8000-00000000a003', 'wordle', 'win', 'daily',
            '2026-05-01T12:10:00Z');
    raise exception 'FAIL: user A inserted a game session owned by user B';
  exception
    when insufficient_privilege then null;
  end;

  -- A browser cannot forge a different user id through the default either.
  if exists (select 1 from public.game_sessions where client_id = '00000000-0000-4000-8000-00000000a003') then
    raise exception 'FAIL: rejected session insert was persisted';
  end if;

  -- Duplicate (user_id, client_id) is rejected.
  begin
    insert into public.game_sessions (client_id, game_id, outcome, mode, ended_at)
    values ('00000000-0000-4000-8000-00000000a001', 'wordle', 'win', 'daily',
            '2026-05-01T12:11:00Z');
    raise exception 'FAIL: duplicate (user_id, client_id) was accepted';
  exception
    when unique_violation then null;
  end;

  -- Invalid game ids are rejected by the check constraint.
  begin
    insert into public.game_sessions (client_id, game_id, outcome, mode, ended_at)
    values ('00000000-0000-4000-8000-00000000a004', 'not-a-game', 'win', 'daily',
            '2026-05-01T12:12:00Z');
    raise exception 'FAIL: invalid game_id was accepted';
  exception
    when check_violation then null;
  end;

  -- Sessions are append-only: clients have no UPDATE or DELETE privilege.
  begin
    update public.game_sessions
       set details = '{"tampered":true}'::jsonb
     where client_id = '00000000-0000-4000-8000-00000000a001';
    raise exception 'FAIL: user A updated a game session';
  exception
    when insufficient_privilege then null;
  end;

  begin
    delete from public.game_sessions
     where client_id = '00000000-0000-4000-8000-00000000a001';
    raise exception 'FAIL: user A deleted a game session';
  exception
    when insufficient_privilege then null;
  end;

  select count(*) into v_rows from public.game_sessions;
  if v_rows <> 2 then
    raise exception 'FAIL: user A should see exactly 2 own sessions (saw %)', v_rows;
  end if;
end
$$;

-- ---------------------------------------------------------------------------
-- 3. As user A: achievements are own-row only
-- ---------------------------------------------------------------------------

do $$
declare
  v_a uuid := 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
  v_b uuid := 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
  v_rows integer;
begin
  insert into public.achievements (achievement_id, progress)
  values ('first_steps', '{"current":1}'::jsonb);
  if (select user_id from public.achievements where achievement_id = 'first_steps') <> v_a then
    raise exception 'FAIL: achievements.user_id was not defaulted from auth.uid()';
  end if;

  update public.achievements
     set progress = '{"current":2}'::jsonb
   where achievement_id = 'first_steps';
  get diagnostics v_rows = row_count;
  if v_rows <> 1 then
    raise exception 'FAIL: user A could not update own achievement';
  end if;

  begin
    insert into public.achievements (user_id, achievement_id)
    values (v_b, 'merge_2048');
    raise exception 'FAIL: user A inserted an achievement for user B';
  exception
    when insufficient_privilege then null;
  end;

  begin
    update public.achievements set user_id = v_b where achievement_id = 'first_steps';
    raise exception 'FAIL: user A moved own achievement to user B';
  exception
    when insufficient_privilege then null;
  end;
end
$$;

-- ---------------------------------------------------------------------------
-- 4. As user B: A's rows are invisible and untouchable; B's rows are separate
-- ---------------------------------------------------------------------------

select
  set_config(
    'request.jwt.claims',
    '{"sub":"bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb","role":"authenticated"}',
    true
  ),
  set_config('request.jwt.claim.sub', 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', true);

do $$
declare
  v_a uuid := 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
  v_b uuid := 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
  v_rows integer;
begin
  if (select count(*) from public.profiles) <> 1
     or not exists (
       select 1 from public.profiles
       where id = v_b and username = 'rls_tmp_b_9f3c'
     ) then
    raise exception 'FAIL: user B should see only own untouched profile';
  end if;

  if (select count(*) from public.user_settings) <> 1
     or not exists (
       select 1 from public.user_settings
       where user_id = v_b and settings = '{"sync_enabled": true}'::jsonb
     ) then
    raise exception 'FAIL: user B should see only own untouched settings';
  end if;

  if (select count(*) from public.game_sessions) <> 0 then
    raise exception 'FAIL: user B can see user A game sessions';
  end if;
  if (select count(*) from public.achievements) <> 0 then
    raise exception 'FAIL: user B can see user A achievements';
  end if;
  if (select count(*) from public.game_progress) <> 0 then
    raise exception 'FAIL: user B can see user A game progress';
  end if;
  if (select count(*) from public.legacy_imports) <> 0 then
    raise exception 'FAIL: user B can see user A import receipts';
  end if;

  -- RLS filters other users' rows out of UPDATE statements too.
  update public.profiles set username = 'hijacked_by_b' where id = v_a;
  get diagnostics v_rows = row_count;
  if v_rows <> 0 then
    raise exception 'FAIL: user B updated user A profile';
  end if;

  update public.user_settings
     set settings = '{"sync_enabled":false}'::jsonb
   where user_id = v_a;
  get diagnostics v_rows = row_count;
  if v_rows <> 0 then
    raise exception 'FAIL: user B updated user A settings';
  end if;

  begin
    insert into public.achievements (user_id, achievement_id)
    values (v_a, 'hijacked_b');
    raise exception 'FAIL: user B inserted an achievement for user A';
  exception
    when insufficient_privilege then null;
  end;

  -- B's own rows are independent from A's.
  insert into public.achievements (achievement_id, progress)
  values ('first_steps', '{"current":1}'::jsonb);
  insert into public.game_sessions (client_id, game_id, outcome, mode, ended_at)
  values ('00000000-0000-4000-8000-00000000b001', 'sudoku', 'win', 'daily',
          '2026-05-02T09:00:00Z');

  if (select count(*) from public.game_sessions) <> 1
     or not exists (
       select 1 from public.game_sessions where client_id = '00000000-0000-4000-8000-00000000b001'
     ) then
    raise exception 'FAIL: user B should see only own session';
  end if;
  if (select count(*) from public.achievements) <> 1 then
    raise exception 'FAIL: user B should see only own achievement';
  end if;
end
$$;

-- ---------------------------------------------------------------------------
-- 5. As user A: import_guest_progress requires authentication
-- ---------------------------------------------------------------------------

select
  set_config('request.jwt.claims', '', true),
  set_config('request.jwt.claim.sub', '', true);

do $$
declare
  v_res jsonb;
begin
  begin
    v_res := public.import_guest_progress(
      'dddddddd-dddd-4ddd-8ddd-ddddddddddd4',
      'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeee3',
      '{"wordle": {"max": {}, "min": {}, "sum": {}}}'::jsonb
    );
    raise exception 'FAIL: import succeeded without an authenticated user';
  exception
    when insufficient_privilege then
      if sqlerrm <> 'not_authenticated' then
        raise exception 'FAIL: expected not_authenticated, got %', sqlerrm;
      end if;
  end;

  if exists (
    select 1 from public.legacy_imports
    where device_id = 'dddddddd-dddd-4ddd-8ddd-ddddddddddd4'
  ) then
    raise exception 'FAIL: unauthenticated import left a receipt behind';
  end if;
end
$$;

-- Back to user A.
select
  set_config(
    'request.jwt.claims',
    '{"sub":"aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa","role":"authenticated"}',
    true
  ),
  set_config('request.jwt.claim.sub', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', true);

-- ---------------------------------------------------------------------------
-- 6. As user A: first import writes receipt + per-game progress
-- ---------------------------------------------------------------------------

do $$
declare
  v_res jsonb;
begin
  v_res := public.import_guest_progress(
    'dddddddd-dddd-4ddd-8ddd-ddddddddddd1',
    'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeee1',
    '{
      "wordle": {
        "max": {"has_data": 1, "daily.best": 4, "daily.streak": 2},
        "min": {},
        "sum": {"daily.played": 7, "daily.won": 5, "daily.total": 22}
      },
      "2048": {
        "max": {"has_data": 1, "best": 1024},
        "min": {},
        "sum": {"hist_len": 3}
      }
    }'::jsonb
  );

  if v_res ->> 'status' <> 'imported' then
    raise exception 'FAIL: first import status was %, expected imported (%)',
      v_res ->> 'status', v_res;
  end if;
  if v_res ->> 'baseline_id' <> 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeee1' then
    raise exception 'FAIL: first import returned wrong baseline_id: %', v_res;
  end if;
  if jsonb_array_length(v_res -> 'games') <> 2
     or not ((v_res -> 'games') @> '["wordle","2048"]'::jsonb) then
    raise exception 'FAIL: first import games payload was %', v_res -> 'games';
  end if;

  if (select count(*) from public.legacy_imports) <> 1 then
    raise exception 'FAIL: expected exactly one receipt visible to user A';
  end if;
  if not exists (
    select 1 from public.legacy_imports
    where user_id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'
      and device_id = 'dddddddd-dddd-4ddd-8ddd-ddddddddddd1'
      and baseline_id = 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeee1'
  ) then
    raise exception 'FAIL: receipt row missing or owned by the wrong user';
  end if;

  if (select count(*) from public.game_progress) <> 2 then
    raise exception 'FAIL: expected 2 game_progress rows for user A';
  end if;
  if (select (baseline -> 'sum' ->> 'daily.played')::numeric
        from public.game_progress where game_id = 'wordle') <> 7
     or (select (baseline -> 'max' ->> 'daily.best')::numeric
        from public.game_progress where game_id = 'wordle') <> 4 then
    raise exception 'FAIL: wordle progress was not imported as expected';
  end if;
  if (select (baseline -> 'max' ->> 'best')::numeric
        from public.game_progress where game_id = '2048') <> 1024
     or (select (baseline -> 'sum' ->> 'hist_len')::numeric
        from public.game_progress where game_id = '2048') <> 3 then
    raise exception 'FAIL: 2048 progress was not imported as expected';
  end if;
end
$$;

-- ---------------------------------------------------------------------------
-- 7. As user A: re-import is idempotent; a mismatched baseline is rejected
-- ---------------------------------------------------------------------------

do $$
declare
  v_res jsonb;
begin
  -- Same device + same baseline id => already_imported, incoming payload ignored.
  v_res := public.import_guest_progress(
    'dddddddd-dddd-4ddd-8ddd-ddddddddddd1',
    'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeee1',
    '{
      "wordle": {"max": {"daily.best": 99}, "min": {}, "sum": {"daily.played": 7}},
      "2048": {"max": {"best": 9999}, "min": {}, "sum": {"hist_len": 3}}
    }'::jsonb
  );
  if v_res ->> 'status' <> 'already_imported'
     or v_res ->> 'baseline_id' <> 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeee1' then
    raise exception 'FAIL: repeat import returned %', v_res;
  end if;
  if (select count(*) from public.legacy_imports) <> 1 then
    raise exception 'FAIL: repeat import created another receipt';
  end if;
  if (select (baseline -> 'sum' ->> 'daily.played')::numeric
        from public.game_progress where game_id = 'wordle') <> 7
     or (select (baseline -> 'max' ->> 'daily.best')::numeric
        from public.game_progress where game_id = 'wordle') <> 4
     or (select (baseline -> 'max' ->> 'best')::numeric
        from public.game_progress where game_id = '2048') <> 1024 then
    raise exception 'FAIL: repeat import changed stored progress (double count?)';
  end if;

  -- Same device + different baseline id => rejected with VL002.
  begin
    v_res := public.import_guest_progress(
      'dddddddd-dddd-4ddd-8ddd-ddddddddddd1',
      'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeee2',
      '{"wordle": {"max": {}, "min": {}, "sum": {"daily.played": 1}}}'::jsonb
    );
    raise exception 'FAIL: mismatched baseline import was accepted';
  exception
    when sqlstate 'VL002' then
      if sqlerrm <> 'baseline_mismatch' then
        raise exception 'FAIL: unexpected baseline mismatch message: %', sqlerrm;
      end if;
  end;

  if (select count(*) from public.legacy_imports) <> 1
     or (select baseline_id from public.legacy_imports
          where device_id = 'dddddddd-dddd-4ddd-8ddd-ddddddddddd1')
        <> 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeee1'
     or (select (baseline -> 'sum' ->> 'daily.played')::numeric
          from public.game_progress where game_id = 'wordle') <> 7 then
    raise exception 'FAIL: mismatch attempt mutated stored state';
  end if;
end
$$;

-- ---------------------------------------------------------------------------
-- 8. As user A: a second device merges greatest / least / sum without double
--    counting untouched games
-- ---------------------------------------------------------------------------

do $$
declare
  v_res jsonb;
begin
  v_res := public.import_guest_progress(
    'dddddddd-dddd-4ddd-8ddd-ddddddddddd2',
    'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeee2',
    '{
      "wordle": {
        "max": {"daily.best": 6, "daily.streak": 4},
        "min": {"daily.time": 20},
        "sum": {"daily.played": 2, "daily.won": 2}
      },
      "echo": {
        "max": {"has_data": 1, "current_level": 3},
        "min": {},
        "sum": {"cleared": 2}
      }
    }'::jsonb
  );
  if v_res ->> 'status' <> 'imported' then
    raise exception 'FAIL: second device import failed: %', v_res;
  end if;

  if (select count(*) from public.legacy_imports) <> 2 then
    raise exception 'FAIL: expected 2 receipts after second device import';
  end if;
  if (select count(*) from public.game_progress) <> 3 then
    raise exception 'FAIL: expected 3 game_progress rows after merge';
  end if;

  -- max = greatest (4 vs 6, 2 vs 4), min = least (20), sum = additive (7+2, 5+2)
  -- while keys missing from one side are preserved (has_data, daily.total).
  if (select (baseline -> 'max' ->> 'has_data')::numeric
        from public.game_progress where game_id = 'wordle') <> 1
     or (select (baseline -> 'max' ->> 'daily.best')::numeric
        from public.game_progress where game_id = 'wordle') <> 6
     or (select (baseline -> 'max' ->> 'daily.streak')::numeric
        from public.game_progress where game_id = 'wordle') <> 4
     or (select (baseline -> 'min' ->> 'daily.time')::numeric
        from public.game_progress where game_id = 'wordle') <> 20
     or (select (baseline -> 'sum' ->> 'daily.played')::numeric
        from public.game_progress where game_id = 'wordle') <> 9
     or (select (baseline -> 'sum' ->> 'daily.won')::numeric
        from public.game_progress where game_id = 'wordle') <> 7
     or (select (baseline -> 'sum' ->> 'daily.total')::numeric
        from public.game_progress where game_id = 'wordle') <> 22 then
    raise exception 'FAIL: wordle merge result wrong: %',
      (select baseline from public.game_progress where game_id = 'wordle');
  end if;

  if (select (baseline -> 'max' ->> 'best')::numeric
        from public.game_progress where game_id = '2048') <> 1024
     or (select (baseline -> 'sum' ->> 'hist_len')::numeric
        from public.game_progress where game_id = '2048') <> 3 then
    raise exception 'FAIL: untouched 2048 progress changed during merge';
  end if;

  if (select (baseline -> 'max' ->> 'current_level')::numeric
        from public.game_progress where game_id = 'echo') <> 3
     or (select (baseline -> 'sum' ->> 'cleared')::numeric
        from public.game_progress where game_id = 'echo') <> 2 then
    raise exception 'FAIL: echo progress was not stored';
  end if;
end
$$;

-- ---------------------------------------------------------------------------
-- 9. As user A: invalid payloads are rejected atomically (no receipt, no rows)
-- ---------------------------------------------------------------------------

do $$
declare
  v_device uuid := 'dddddddd-dddd-4ddd-8ddd-ddddddddddd3';
  v_baseline uuid := 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeee3';
begin
  begin
    perform public.import_guest_progress(v_device, v_baseline,
      '{"chess": {"max": {}, "min": {}, "sum": {}}}'::jsonb);
    raise exception 'FAIL: unknown game id was accepted';
  exception
    when invalid_parameter_value then
      if sqlerrm <> 'invalid_games' then
        raise exception 'FAIL: unknown game id raised %', sqlerrm;
      end if;
  end;

  begin
    perform public.import_guest_progress(v_device, v_baseline,
      '{"wordle": {"max": {}, "min": {}, "sum": {"daily.played": -1}}}'::jsonb);
    raise exception 'FAIL: negative stat value was accepted';
  exception
    when invalid_parameter_value then
      if sqlerrm <> 'invalid_games' then
        raise exception 'FAIL: negative value raised %', sqlerrm;
      end if;
  end;

  begin
    perform public.import_guest_progress(v_device, v_baseline,
      '{"wordle": {"max": {}, "min": {}, "sum": {"daily.played": "7"}}}'::jsonb);
    raise exception 'FAIL: string stat value was accepted';
  exception
    when invalid_parameter_value then
      if sqlerrm <> 'invalid_games' then
        raise exception 'FAIL: string value raised %', sqlerrm;
      end if;
  end;

  begin
    perform public.import_guest_progress(v_device, v_baseline,
      '{"wordle": {"max": {}, "min": {}, "sum": {}, "extra": {}}}'::jsonb);
    raise exception 'FAIL: extra baseline key was accepted';
  exception
    when invalid_parameter_value then
      if sqlerrm <> 'invalid_games' then
        raise exception 'FAIL: extra baseline key raised %', sqlerrm;
      end if;
  end;

  begin
    perform public.import_guest_progress(v_device, v_baseline,
      '{"wordle": {"max": {}, "min": {}}}'::jsonb);
    raise exception 'FAIL: baseline missing its sum map was accepted';
  exception
    when invalid_parameter_value then
      if sqlerrm <> 'invalid_games' then
        raise exception 'FAIL: missing map raised %', sqlerrm;
      end if;
  end;

  begin
    perform public.import_guest_progress(v_device, v_baseline, '{}'::jsonb);
    raise exception 'FAIL: empty games object was accepted';
  exception
    when invalid_parameter_value then
      if sqlerrm <> 'invalid_games' then
        raise exception 'FAIL: empty games object raised %', sqlerrm;
      end if;
  end;

  begin
    perform public.import_guest_progress(v_device, v_baseline, null);
    raise exception 'FAIL: null games was accepted';
  exception
    when invalid_parameter_value then
      if sqlerrm <> 'invalid_games' then
        raise exception 'FAIL: null games raised %', sqlerrm;
      end if;
  end;

  begin
    perform public.import_guest_progress(v_device, null,
      '{"wordle": {"max": {}, "min": {}, "sum": {}}}'::jsonb);
    raise exception 'FAIL: null baseline id was accepted';
  exception
    when invalid_parameter_value then
      if sqlerrm <> 'invalid_arguments' then
        raise exception 'FAIL: null baseline id raised %', sqlerrm;
      end if;
  end;

  if exists (select 1 from public.legacy_imports where device_id = v_device) then
    raise exception 'FAIL: rejected import left a receipt behind';
  end if;
  if (select count(*) from public.game_progress) <> 3 then
    raise exception 'FAIL: rejected imports changed game_progress';
  end if;
end
$$;

-- ---------------------------------------------------------------------------
-- 10. As user A: game_progress / legacy_imports are read-only for clients
-- ---------------------------------------------------------------------------

do $$
begin
  begin
    insert into public.game_progress (user_id, game_id, baseline)
    values ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'wordle',
            '{"max": {}, "min": {}, "sum": {}}'::jsonb);
    raise exception 'FAIL: client inserted into game_progress directly';
  exception
    when insufficient_privilege then null;
  end;

  begin
    update public.game_progress
       set baseline = '{"max": {}, "min": {}, "sum": {}}'::jsonb
     where game_id = 'wordle';
    raise exception 'FAIL: client updated game_progress directly';
  exception
    when insufficient_privilege then null;
  end;

  begin
    delete from public.game_progress where game_id = 'wordle';
    raise exception 'FAIL: client deleted from game_progress directly';
  exception
    when insufficient_privilege then null;
  end;

  begin
    insert into public.legacy_imports (user_id, device_id, baseline_id, baseline)
    values ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
            'dddddddd-dddd-4ddd-8ddd-ddddddddddd4',
            'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeee3',
            '{"max": {}, "min": {}, "sum": {}}'::jsonb);
    raise exception 'FAIL: client inserted into legacy_imports directly';
  exception
    when insufficient_privilege then null;
  end;

  begin
    update public.legacy_imports
       set baseline = '{}'::jsonb
     where device_id = 'dddddddd-dddd-4ddd-8ddd-ddddddddddd1';
    raise exception 'FAIL: client updated legacy_imports directly';
  exception
    when insufficient_privilege then null;
  end;

  begin
    delete from public.legacy_imports
     where device_id = 'dddddddd-dddd-4ddd-8ddd-ddddddddddd1';
    raise exception 'FAIL: client deleted from legacy_imports directly';
  exception
    when insufficient_privilege then null;
  end;
end
$$;

-- ---------------------------------------------------------------------------
-- 11. As user B: receipts are keyed by (user_id, device_id), so B can import
--     independently for the same device id without touching A's data
-- ---------------------------------------------------------------------------

select
  set_config(
    'request.jwt.claims',
    '{"sub":"bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb","role":"authenticated"}',
    true
  ),
  set_config('request.jwt.claim.sub', 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', true);

do $$
declare
  v_res jsonb;
begin
  if (select count(*) from public.legacy_imports) <> 0 then
    raise exception 'FAIL: user B can see user A import receipts';
  end if;
  if (select count(*) from public.game_progress) <> 0 then
    raise exception 'FAIL: user B can see user A game progress';
  end if;

  v_res := public.import_guest_progress(
    'dddddddd-dddd-4ddd-8ddd-ddddddddddd1',
    'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeee1',
    '{"blackjack": {"max": {"has_data": 1, "bank": 1500}, "min": {}, "sum": {}}}'::jsonb
  );
  if v_res ->> 'status' <> 'imported' then
    raise exception 'FAIL: user B import failed: %', v_res;
  end if;

  if (select count(*) from public.legacy_imports) <> 1
     or not exists (
       select 1 from public.legacy_imports
       where user_id = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'
         and device_id = 'dddddddd-dddd-4ddd-8ddd-ddddddddddd1'
     ) then
    raise exception 'FAIL: user B receipt was not stored under user B';
  end if;

  if (select count(*) from public.game_progress) <> 1
     or not exists (
       select 1 from public.game_progress
       where user_id = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'
         and game_id = 'blackjack'
     ) then
    raise exception 'FAIL: user B progress was not stored under user B';
  end if;

  begin
    perform public.import_guest_progress(
      'dddddddd-dddd-4ddd-8ddd-ddddddddddd1',
      'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeee2',
      '{"blackjack": {"max": {}, "min": {}, "sum": {}}}'::jsonb
    );
    raise exception 'FAIL: user B imported a mismatched baseline for its device';
  exception
    when sqlstate 'VL002' then null;
  end;
end
$$;

-- ---------------------------------------------------------------------------
-- 12. As user A again: A's data is intact and none of B's rows leak through
-- ---------------------------------------------------------------------------

select
  set_config(
    'request.jwt.claims',
    '{"sub":"aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa","role":"authenticated"}',
    true
  ),
  set_config('request.jwt.claim.sub', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', true);

do $$
begin
  if (select count(*) from public.legacy_imports) <> 2 then
    raise exception 'FAIL: user A should still see only own 2 receipts';
  end if;
  if exists (
    select 1 from public.legacy_imports
    where user_id = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'
  ) then
    raise exception 'FAIL: user A can see user B receipt';
  end if;
  if (select count(*) from public.game_progress) <> 3
     or exists (select 1 from public.game_progress where game_id = 'blackjack') then
    raise exception 'FAIL: user B import leaked into user A game_progress';
  end if;
  if (select (baseline -> 'sum' ->> 'daily.played')::numeric
        from public.game_progress where game_id = 'wordle') <> 9 then
    raise exception 'FAIL: user A wordle progress changed after user B activity';
  end if;
  if (select count(*) from public.game_sessions) <> 2 then
    raise exception 'FAIL: user A should still see only own 2 sessions';
  end if;
  if (select count(*) from public.achievements) <> 1
     or exists (select 1 from public.achievements where achievement_id = 'merge_2048') then
    raise exception 'FAIL: user A achievements were affected by user B';
  end if;
end
$$;

-- ---------------------------------------------------------------------------
-- 13. As anon: no table access and no import RPC; only username lookup works
-- ---------------------------------------------------------------------------

set local role anon;

do $$
begin
  begin
    perform public.import_guest_progress(
      'dddddddd-dddd-4ddd-8ddd-ddddddddddd4',
      'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeee3',
      '{"wordle": {"max": {}, "min": {}, "sum": {}}}'::jsonb
    );
    raise exception 'FAIL: anon executed import_guest_progress';
  exception
    when insufficient_privilege then null;
  end;

  begin
    perform 1 from public.profiles limit 1;
    raise exception 'FAIL: anon read public.profiles';
  exception
    when insufficient_privilege then null;
  end;

  begin
    perform 1 from public.user_settings limit 1;
    raise exception 'FAIL: anon read public.user_settings';
  exception
    when insufficient_privilege then null;
  end;

  begin
    perform 1 from public.game_sessions limit 1;
    raise exception 'FAIL: anon read public.game_sessions';
  exception
    when insufficient_privilege then null;
  end;

  begin
    perform 1 from public.achievements limit 1;
    raise exception 'FAIL: anon read public.achievements';
  exception
    when insufficient_privilege then null;
  end;

  begin
    perform 1 from public.game_progress limit 1;
    raise exception 'FAIL: anon read public.game_progress';
  exception
    when insufficient_privilege then null;
  end;

  begin
    perform 1 from public.legacy_imports limit 1;
    raise exception 'FAIL: anon read public.legacy_imports';
  exception
    when insufficient_privilege then null;
  end;

  if public.is_username_available('rls_tmp_a_renamed') is not false then
    raise exception 'FAIL: is_username_available should report a taken username as false';
  end if;
  if public.is_username_available('rls_unused_name_9f3c') is not true then
    raise exception 'FAIL: is_username_available should report a free username as true';
  end if;
end
$$;

reset role;

-- ---------------------------------------------------------------------------
-- 14. Final superuser inspection: stored rows match what the RLS-limited
--     sessions could and could not change
-- ---------------------------------------------------------------------------

do $$
declare
  v_a uuid := 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
  v_b uuid := 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
begin
  if (select username from public.profiles where id = v_a) <> 'rls_tmp_a_renamed' then
    raise exception 'FAIL: user A profile was modified unexpectedly';
  end if;
  if (select username from public.profiles where id = v_b) <> 'rls_tmp_b_9f3c' then
    raise exception 'FAIL: user B profile was modified unexpectedly';
  end if;

  if (select settings from public.user_settings where user_id = v_a)
       <> '{"sync_enabled": false}'::jsonb then
    raise exception 'FAIL: user A settings were not persisted as expected';
  end if;
  if (select settings from public.user_settings where user_id = v_b)
       <> '{"sync_enabled": true}'::jsonb then
    raise exception 'FAIL: user B settings were modified unexpectedly';
  end if;

  if (select count(*) from public.game_sessions where user_id = v_a) <> 2 then
    raise exception 'FAIL: user A session count is wrong';
  end if;
  if (select count(*) from public.game_sessions where user_id = v_b) <> 1 then
    raise exception 'FAIL: user B session count is wrong';
  end if;

  if (select count(*) from public.legacy_imports where user_id = v_a) <> 2
     or (select count(*) from public.legacy_imports where user_id = v_b) <> 1 then
    raise exception 'FAIL: receipt counts are wrong';
  end if;

  if (select count(*) from public.game_progress where user_id = v_a) <> 3
     or (select count(*) from public.game_progress where user_id = v_b) <> 1 then
    raise exception 'FAIL: game_progress counts are wrong';
  end if;
  if (select (baseline -> 'sum' ->> 'daily.played')::numeric
        from public.game_progress
       where user_id = v_a and game_id = 'wordle') <> 9 then
    raise exception 'FAIL: user A wordle total is wrong';
  end if;
  if (select (baseline -> 'max' ->> 'bank')::numeric
        from public.game_progress
       where user_id = v_b and game_id = 'blackjack') <> 1500 then
    raise exception 'FAIL: user B blackjack progress is wrong';
  end if;
end
$$;

select 'supabase/tests/rls.sql: all checks passed' as result;

rollback;
