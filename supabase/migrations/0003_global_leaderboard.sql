-- VoidLab global leaderboard.
--
-- One best result per player per game, derived only from rounds synced to
-- public.game_sessions and public display names from public.profiles. The
-- function is security definer so signed-out visitors can read the board
-- without exposing emails, user ids, raw session rows, or legacy aggregates.
--
-- Every metric is "higher is better":
--   2048             best score
--   blackjack        peak bankroll after a round (details.bank)
--   wordle           longest daily win streak (consecutive solved days)
--   verbal-memory    best score
--   number-memory    best score (digits recalled)
--   visual-memory    highest level reached (score)
--   sudoku           best banked score on a winning board
--   minesweeper      best 3BV/s rate on a won board
--   signal           count of 3-star solves
--   dropfour         count of unassisted practice wins vs the computer
--   echo             highest level cleared in campaign or endless
--
-- Ties share the same place and percentile. Ordering inside a tie uses the
-- earliest time the value was reached, then username, then user id. Ranks are
-- capped at the top 50 returned players; total_players still counts everyone.

create index if not exists game_sessions_game_user_idx
  on public.game_sessions (game_id, user_id);

create or replace function public.get_leaderboard(p_game_id text, p_limit integer default 50)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
with
params as (
  select
    p_game_id::text as game_id,
    least(greatest(coalesce(p_limit, 50), 1), 50) as lim
),
-- Games whose best result is a single winning round (max value).
single_round_candidates as (
  select g.user_id, g.game_id, g.value, g.ended_at
  from (
    select user_id, '2048'::text as game_id, score::numeric as value, ended_at
    from public.game_sessions
    where game_id = '2048' and score is not null and score > 0

    union all

    select s.user_id, 'blackjack'::text, v.val, s.ended_at
    from public.game_sessions s
    cross join lateral (
      select case
        when jsonb_typeof(s.details->'bank') = 'number' then (s.details->>'bank')::numeric
      end as val
    ) v
    where s.game_id = 'blackjack' and v.val > 0

    union all

    select user_id, 'verbal-memory'::text, score::numeric, ended_at
    from public.game_sessions
    where game_id = 'verbal-memory' and score is not null and score > 0

    union all

    select user_id, 'number-memory'::text, score::numeric, ended_at
    from public.game_sessions
    where game_id = 'number-memory' and score is not null and score > 0

    union all

    select user_id, 'visual-memory'::text, score::numeric, ended_at
    from public.game_sessions
    where game_id = 'visual-memory' and score is not null and score > 0

    union all

    select user_id, 'sudoku'::text, score::numeric, ended_at
    from public.game_sessions
    where game_id = 'sudoku' and outcome = 'win' and score is not null and score > 0

    union all

    select s.user_id, 'minesweeper'::text, v.val, s.ended_at
    from public.game_sessions s
    cross join lateral (
      select case
        when jsonb_typeof(s.details->'rate') = 'number' then (s.details->>'rate')::numeric
      end as val
    ) v
    where s.game_id = 'minesweeper' and s.outcome = 'win' and v.val > 0

    union all

    select s.user_id, 'echo'::text, v.val, s.ended_at
    from public.game_sessions s
    cross join lateral (
      select case
        when jsonb_typeof(s.details->'level') = 'number' then (s.details->>'level')::numeric
      end as val
    ) v
    where s.game_id = 'echo' and s.outcome = 'win' and s.mode in ('campaign', 'endless') and v.val > 0
  ) g
  join params p on p.game_id = g.game_id
),
-- Wordle: consecutive daily-win day numbers (details.day); gaps and losses break runs.
wordle_days as (
  select
    d.user_id,
    d.day,
    max(d.ended_at) as last_win_at
  from (
    select
      s.user_id,
      s.ended_at,
      trunc(x.day_val)::integer as day
    from public.game_sessions s
    join params p on p.game_id = 'wordle'
    cross join lateral (
      select case
        when jsonb_typeof(s.details->'day') = 'number' then (s.details->>'day')::numeric
      end as day_val
    ) x
    where s.game_id = 'wordle'
      and s.mode = 'daily'
      and s.outcome = 'win'
      and x.day_val is not null
      and x.day_val = trunc(x.day_val)
      and x.day_val between -1000000 and 1000000
  ) d
  group by d.user_id, d.day
),
wordle_numbered as (
  select
    user_id,
    day,
    last_win_at,
    day - (row_number() over (partition by user_id order by day))::integer as grp
  from wordle_days
),
wordle_streaks as (
  select
    user_id,
    'wordle'::text as game_id,
    count(*)::numeric as value,
    max(last_win_at) as ended_at
  from wordle_numbered
  group by user_id, grp
),
-- Games whose total is the count of qualifying rounds. Each branch is gated on
-- the requested game so the other branches never scan.
count_candidates as (
  select s.user_id, 'dropfour'::text as game_id, s.ended_at
  from public.game_sessions s
  join params p on p.game_id = 'dropfour'
  where s.game_id = 'dropfour'
    and s.mode = 'practice'
    and s.outcome = 'win'
    and coalesce(s.details->>'assisted', 'false') <> 'true'

  union all

  select s.user_id, 'signal'::text, s.ended_at
  from public.game_sessions s
  join params p on p.game_id = 'signal'
  cross join lateral (
    select case
      when jsonb_typeof(s.details->'rating') = 'number' then (s.details->>'rating')::numeric
    end as rating
  ) r
  where s.game_id = 'signal'
    and s.outcome = 'win'
    and r.rating >= 3
),
single_best as (
  select distinct on (user_id, game_id) user_id, game_id, value, ended_at
  from (
    select user_id, game_id, value, ended_at from single_round_candidates
    union all
    select user_id, game_id, value, ended_at from wordle_streaks
  ) combined
  order by user_id, game_id, value desc, ended_at asc
),
count_best as (
  select
    c.user_id,
    c.game_id,
    count(*)::numeric as value,
    max(c.ended_at) as ended_at
  from count_candidates c
  group by c.user_id, c.game_id
),
best as (
  select user_id, game_id, value, ended_at from single_best
  union all
  select user_id, game_id, value, ended_at from count_best
),
players as (
  select
    b.user_id,
    b.game_id,
    b.value,
    b.ended_at,
    coalesce(
      nullif(p.username, ''),
      'player_' || substr(replace(b.user_id::text, '-', ''), 1, 13)
    ) as username
  from best b
  left join public.profiles p on p.id = b.user_id
),
ranked as (
  select
    user_id,
    game_id,
    value,
    ended_at,
    username,
    row_number() over (
      order by value desc, ended_at asc, lower(username) asc, user_id asc
    ) as position,
    rank() over (order by value desc) as place,
    count(*) over () as total_players
  from players
),
visible as (
  select * from ranked
  where position <= (select lim from params)
)
select jsonb_build_object(
  'game_id', (select game_id from params),
  'total_players', coalesce((select max(total_players) from ranked), 0),
  'rows', coalesce(
    (
      select jsonb_agg(
        jsonb_build_object(
          'position', v.position,
          'place', v.place,
          'username', v.username,
          'value', v.value,
          'percentile', ceil(v.place * 100.0 / v.total_players)::integer,
          'is_me', coalesce(v.user_id = auth.uid(), false)
        )
        order by v.position
      )
      from visible v
    ),
    '[]'::jsonb
  ),
  'me', (
    select jsonb_build_object(
      'position', m.position,
      'place', m.place,
      'username', m.username,
      'value', m.value,
      'percentile', ceil(m.place * 100.0 / m.total_players)::integer
    )
    from ranked m
    where m.user_id = auth.uid()
  )
);
$$;

revoke all on function public.get_leaderboard(text, integer) from public, anon, authenticated;
grant execute on function public.get_leaderboard(text, integer) to anon, authenticated;

comment on function public.get_leaderboard(text, integer) is
  'Public top-50 leaderboard for one game plus the caller''s own standing. Returns only display names, metric values, places, and percentiles.';
