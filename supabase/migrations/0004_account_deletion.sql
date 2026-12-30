-- VoidLab account deletion.
--
-- A signed-in player can permanently delete their own account. The caller is
-- taken only from auth.uid(); there is no argument to spoof. The function is
-- security definer because auth.users is not writable by authenticated clients
-- and it is granted only to authenticated.
--
-- Every public table references auth.users(id) on delete cascade, so the
-- profile, game sessions (and therefore leaderboard entries), legacy progress,
-- import receipts, settings, and achievements are removed with the user.
-- Supabase Auth cascades identities, sessions, and refresh tokens too.

create or replace function public.delete_account()
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '42501';
  end if;

  delete from auth.users where id = v_uid;
  return found;
end;
$$;

revoke all on function public.delete_account() from public, anon, authenticated;
grant execute on function public.delete_account() to authenticated;

comment on function public.delete_account() is
  'Permanently deletes the signed-in caller''s account and all cascading data. Returns true when an auth user row was removed.';
