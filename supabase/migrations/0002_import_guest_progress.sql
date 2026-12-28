-- Atomic guest-to-account aggregate import.
--
-- A guest's legacy stats are captured once into a frozen baseline
-- ({ max, min, sum } flat numeric maps per game). This RPC merges that
-- baseline into public.game_progress (max = greatest, min = least,
-- sum = additive) and records a receipt in public.legacy_imports keyed by
-- (user_id, device_id) so the same device can never be merged twice.
--
-- Everything runs in one transaction: either the receipt + all merged
-- aggregates commit together, or nothing changes.

-- ---------------------------------------------------------------------------
-- Validation / merge helpers (internal; execute revoked from clients)
-- ---------------------------------------------------------------------------

create or replace function public.is_valid_stat_baseline(p_baseline jsonb)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select case
    when jsonb_typeof(p_baseline) is distinct from 'object' then false
    when not (p_baseline ? 'max' and p_baseline ? 'min' and p_baseline ? 'sum') then false
    when (select count(*) from jsonb_object_keys(p_baseline)) <> 3 then false
    when jsonb_typeof(p_baseline -> 'max') is distinct from 'object' then false
    when jsonb_typeof(p_baseline -> 'min') is distinct from 'object' then false
    when jsonb_typeof(p_baseline -> 'sum') is distinct from 'object' then false
    when (select count(*) from jsonb_object_keys(p_baseline -> 'max')) > 128 then false
    when (select count(*) from jsonb_object_keys(p_baseline -> 'min')) > 128 then false
    when (select count(*) from jsonb_object_keys(p_baseline -> 'sum')) > 128 then false
    else not exists (
      select 1
      from unnest(array['max', 'min', 'sum']) as op(name)
      cross join lateral jsonb_each(p_baseline -> op.name) as kv(k, v)
      where kv.k !~ '^[A-Za-z0-9_.]{1,64}$'
         or jsonb_typeof(kv.v) <> 'number'
         or (kv.v #>> '{}')::numeric < 0
         or (kv.v #>> '{}')::numeric > 1000000000000000
    )
  end;
$$;

revoke all on function public.is_valid_stat_baseline(jsonb) from public, anon, authenticated;

create or replace function public.merge_stat_baselines(p_existing jsonb, p_incoming jsonb)
returns jsonb
language plpgsql
immutable
set search_path = ''
as $$
declare
  v_out jsonb := '{}'::jsonb;
  v_op text;
  v_map jsonb;
  v_key text;
  v_old numeric;
  v_new numeric;
  v_res numeric;
begin
  foreach v_op in array array['max', 'min', 'sum'] loop
    v_map := '{}'::jsonb;
    for v_key in
      select k from (
        select jsonb_object_keys(coalesce(p_existing -> v_op, '{}'::jsonb)) as k
        union
        select jsonb_object_keys(coalesce(p_incoming -> v_op, '{}'::jsonb)) as k
      ) keys
    loop
      v_old := (p_existing -> v_op ->> v_key)::numeric;
      v_new := (p_incoming -> v_op ->> v_key)::numeric;

      if v_op = 'max' then
        v_res := greatest(v_old, v_new);
      elsif v_op = 'min' then
        v_res := least(v_old, v_new);
      else
        v_res := coalesce(v_old, 0) + coalesce(v_new, 0);
      end if;

      v_map := v_map || jsonb_build_object(v_key, v_res);
    end loop;
    v_out := v_out || jsonb_build_object(v_op, v_map);
  end loop;

  return v_out;
end;
$$;

revoke all on function public.merge_stat_baselines(jsonb, jsonb) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- import_guest_progress
-- ---------------------------------------------------------------------------

create or replace function public.import_guest_progress(
  p_device_id uuid,
  p_baseline_id uuid,
  p_games jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_existing_baseline_id uuid;
  v_game_id text;
  v_incoming jsonb;
  v_merged_games text[] := array[]::text[];
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '42501';
  end if;

  if p_device_id is null or p_baseline_id is null then
    raise exception 'invalid_arguments' using errcode = '22023';
  end if;

  if p_games is null or jsonb_typeof(p_games) <> 'object' then
    raise exception 'invalid_games' using errcode = '22023';
  end if;

  if (select count(*) from jsonb_object_keys(p_games)) not between 1 and 11 then
    raise exception 'invalid_games' using errcode = '22023';
  end if;

  -- Validate every game before touching any row.
  for v_game_id, v_incoming in select key, value from jsonb_each(p_games) loop
    if v_game_id not in (
      'wordle', 'sudoku', 'minesweeper', 'signal', 'dropfour', 'echo',
      '2048', 'blackjack', 'verbal-memory', 'number-memory', 'visual-memory'
    ) then
      raise exception 'invalid_games' using errcode = '22023';
    end if;
    if not public.is_valid_stat_baseline(v_incoming) then
      raise exception 'invalid_games' using errcode = '22023';
    end if;
  end loop;

  -- Claim the receipt first. A concurrent call for the same device blocks on
  -- the primary key and then observes this committed receipt.
  insert into public.legacy_imports (user_id, device_id, baseline_id, baseline)
  values (v_uid, p_device_id, p_baseline_id, p_games)
  on conflict (user_id, device_id) do nothing;

  if not found then
    select li.baseline_id
      into v_existing_baseline_id
      from public.legacy_imports li
     where li.user_id = v_uid and li.device_id = p_device_id;

    if v_existing_baseline_id = p_baseline_id then
      return jsonb_build_object(
        'status', 'already_imported',
        'baseline_id', v_existing_baseline_id
      );
    end if;

    -- A different snapshot for a device we already merged is never applied
    -- automatically: that could double count stats.
    raise exception 'baseline_mismatch' using errcode = 'VL002';
  end if;

  for v_game_id, v_incoming in select key, value from jsonb_each(p_games) loop
    insert into public.game_progress (user_id, game_id, baseline)
    values (v_uid, v_game_id, v_incoming)
    on conflict (user_id, game_id) do update
      set baseline = public.merge_stat_baselines(public.game_progress.baseline, excluded.baseline),
          updated_at = now();
    v_merged_games := array_append(v_merged_games, v_game_id);
  end loop;

  return jsonb_build_object(
    'status', 'imported',
    'baseline_id', p_baseline_id,
    'games', to_jsonb(v_merged_games)
  );
end;
$$;

revoke all on function public.import_guest_progress(uuid, uuid, jsonb) from public, anon, authenticated;
grant execute on function public.import_guest_progress(uuid, uuid, jsonb) to authenticated;
