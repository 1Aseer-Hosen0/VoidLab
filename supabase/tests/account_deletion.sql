-- Account deletion RPC tests.
--
-- Applies the migrations, then verifies that public.delete_account():
--   * is executable only by authenticated users (never anon);
--   * derives the account from auth.uid(), never from an argument;
--   * removes the caller's auth user and every cascading public row;
--   * leaves another account's auth user and data untouched;
--   * returns false (without error) when called again with a stale session.
--
-- Run as a database owner / superuser (e.g. `postgres`) against a Supabase
-- database with all migrations applied, or paste into the Supabase SQL editor.
-- The script runs inside a single transaction and ends with ROLLBACK.

begin;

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
    'delete_test_a@voidlab.test',
    '',
    now(),
    '{"provider":"email","providers":["email"]}'::jsonb,
    '{"username":"rls_del_a_7c2e"}'::jsonb,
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
    'delete_test_b@voidlab.test',
    '',
    now(),
    '{"provider":"email","providers":["email"]}'::jsonb,
    '{"username":"rls_del_b_7c2e"}'::jsonb,
    now(),
    now(),
    '',
    '',
    '',
    ''
  );

insert into public.game_sessions (user_id, client_id, game_id, outcome, mode, score, ended_at, details) values
  (
    'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
    'cccccccc-cccc-4ccc-8ccc-ccccccccccc1',
    '2048',
    'win',
    'practice',
    1024,
    now(),
    '{}'::jsonb
  ),
  (
    'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
    'cccccccc-cccc-4ccc-8ccc-ccccccccccc2',
    '2048',
    'win',
    'practice',
    2048,
    now(),
    '{}'::jsonb
  );

insert into public.achievements (user_id, achievement_id) values
  ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'first_win'),
  ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', 'first_win');

insert into public.game_progress (user_id, game_id, baseline) values
  (
    'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
    'wordle',
    '{"max": {}, "min": {}, "sum": {"daily.played": 3}}'::jsonb
  ),
  (
    'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
    'wordle',
    '{"max": {}, "min": {}, "sum": {"daily.played": 5}}'::jsonb
  );

insert into public.legacy_imports (user_id, device_id, baseline_id, baseline) values
  (
    'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
    'dddddddd-dddd-4ddd-8ddd-ddddddddddd1',
    'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeee1',
    '{"max": {}, "min": {}, "sum": {"daily.played": 3}}'::jsonb
  ),
  (
    'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
    'dddddddd-dddd-4ddd-8ddd-ddddddddddd2',
    'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeee2',
    '{"max": {}, "min": {}, "sum": {"daily.played": 5}}'::jsonb
  );

update public.user_settings
   set settings = '{"sync_enabled": false}'::jsonb
 where user_id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';

-- ---------------------------------------------------------------------------
-- As user A: delete own account, then confirm every owned row is gone
-- ---------------------------------------------------------------------------

set local role authenticated;

select
  set_config(
    'request.jwt.claims',
    '{"sub":"aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa","role":"authenticated"}',
    true
  ),
  set_config('request.jwt.claim.sub', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', true);

do $$
declare
  v_result boolean;
begin
  if (select count(*) from public.profiles) <> 1
     or (select username from public.profiles) <> 'rls_del_a_7c2e' then
    raise exception 'SETUP FAIL: user A cannot read own profile before delete';
  end if;
  if (select count(*) from public.game_sessions) <> 1
     or (select count(*) from public.achievements) <> 1
     or (select count(*) from public.game_progress) <> 1
     or (select count(*) from public.legacy_imports) <> 1
     or (select settings from public.user_settings) <> '{"sync_enabled": false}'::jsonb then
    raise exception 'SETUP FAIL: user A seed data is incomplete';
  end if;

  v_result := public.delete_account();
  if v_result is not true then
    raise exception 'FAIL: delete_account() returned %, expected true', v_result;
  end if;

  if exists (select 1 from public.profiles)
     or exists (select 1 from public.game_sessions)
     or exists (select 1 from public.user_settings)
     or exists (select 1 from public.game_progress)
     or exists (select 1 from public.legacy_imports)
     or exists (select 1 from public.achievements) then
    raise exception 'FAIL: deleting user A left public rows behind';
  end if;

  -- A stale JWT can call it again; there is no row left to remove.
  v_result := public.delete_account();
  if v_result is not false then
    raise exception 'FAIL: second delete_account() returned %, expected false', v_result;
  end if;
end
$$;

-- ---------------------------------------------------------------------------
-- As user B: own data survived A's deletion
-- ---------------------------------------------------------------------------

select
  set_config(
    'request.jwt.claims',
    '{"sub":"bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb","role":"authenticated"}',
    true
  ),
  set_config('request.jwt.claim.sub', 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', true);

do $$
begin
  if (select count(*) from public.profiles) <> 1
     or (select username from public.profiles) <> 'rls_del_b_7c2e' then
    raise exception 'FAIL: user B profile was affected by A deletion';
  end if;
  if (select count(*) from public.game_sessions) <> 1
     or (select count(*) from public.achievements) <> 1
     or (select count(*) from public.game_progress) <> 1
     or (select count(*) from public.legacy_imports) <> 1
     or (select settings from public.user_settings) <> '{"sync_enabled": true}'::jsonb then
    raise exception 'FAIL: user B data was affected by A deletion';
  end if;
end
$$;

-- ---------------------------------------------------------------------------
-- As anon: the RPC is not executable
-- ---------------------------------------------------------------------------

set local role anon;

do $$
begin
  begin
    perform public.delete_account();
    raise exception 'FAIL: anon executed delete_account';
  exception
    when insufficient_privilege then null;
  end;
end
$$;

reset role;

-- ---------------------------------------------------------------------------
-- Superuser inspection: auth user A is gone, auth user B and B's data remain
-- ---------------------------------------------------------------------------

do $$
declare
  v_a uuid := 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
  v_b uuid := 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
begin
  if exists (select 1 from auth.users where id = v_a) then
    raise exception 'FAIL: auth user A still exists after delete_account()';
  end if;
  if not exists (select 1 from auth.users where id = v_b) then
    raise exception 'FAIL: auth user B was removed by A delete_account()';
  end if;

  if exists (select 1 from public.profiles where id = v_a)
     or exists (select 1 from public.user_settings where user_id = v_a)
     or exists (select 1 from public.game_sessions where user_id = v_a)
     or exists (select 1 from public.game_progress where user_id = v_a)
     or exists (select 1 from public.legacy_imports where user_id = v_a)
     or exists (select 1 from public.achievements where user_id = v_a) then
    raise exception 'FAIL: public rows for A remain after cascade';
  end if;

  if (select count(*) from public.profiles where id = v_b) <> 1
     or (select count(*) from public.user_settings where user_id = v_b) <> 1
     or (select count(*) from public.game_sessions where user_id = v_b) <> 1
     or (select count(*) from public.game_progress where user_id = v_b) <> 1
     or (select count(*) from public.legacy_imports where user_id = v_b) <> 1
     or (select count(*) from public.achievements where user_id = v_b) <> 1 then
    raise exception 'FAIL: user B rows are missing after A deletion';
  end if;

  if has_function_privilege('anon', 'public.delete_account()', 'execute') then
    raise exception 'FAIL: anon has execute privilege on delete_account';
  end if;
  if not has_function_privilege('authenticated', 'public.delete_account()', 'execute') then
    raise exception 'FAIL: authenticated lacks execute privilege on delete_account';
  end if;
end
$$;

select 'supabase/tests/account_deletion.sql: all checks passed' as result;

rollback;
