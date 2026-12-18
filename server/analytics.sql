-- Run as the database owner, only for the production schema. No public RPC.
create table if not exists warlord_chess.activity_days (
  day date not null,
  visitor text not null,
  last_seen timestamptz not null default now(),
  played boolean not null,
  primary key(day, visitor)
);
create index if not exists current_visitors on warlord_chess.activity_days (last_seen);
create index if not exists playing_days on warlord_chess.activity_days (visitor, day) where played;

create table if not exists warlord_chess.room_counts (
  room text primary key,
  created_at timestamptz not null default now(),
  paired_at timestamptz
);

create table if not exists warlord_chess.match_stats (
  mode text not null check (mode in ('online','local','ai','campaign')),
  match_key text not null,
  started_at timestamptz not null default now(),
  red text not null, black text not null,
  human text check (human in ('red','black')),
  difficulty text,
  moves integer not null check (moves >= 0),
  result text check (result in ('red','black','draw')),
  seconds integer check (seconds >= 0),
  primary key (mode, match_key),
  check ((result is null) = (seconds is null))
);
create index if not exists matches_by_start on warlord_chess.match_stats (started_at);
alter table warlord_chess.activity_days enable row level security;
alter table warlord_chess.room_counts enable row level security;
alter table warlord_chess.match_stats enable row level security;
revoke all on warlord_chess.activity_days, warlord_chess.room_counts, warlord_chess.match_stats from public, anon, authenticated;

-- Only a successful, committed change of the authoritative snapshot can count.
-- Never stop a game or log its content on an analytics failure.
create or replace function warlord_chess.record_room_stats() returns trigger
language plpgsql security invoker set search_path = '' as $$
declare
  room_hash text;
  game jsonb;
  game_key text;
  moves_now int;
  outcome text;
begin
  if tg_op = 'UPDATE' and new.data->>'revision' = old.data->>'revision' then return null; end if;
  room_hash := encode(sha256(convert_to('room:' || new.id, 'UTF8')), 'hex');
  if tg_op = 'INSERT' then
    insert into warlord_chess.room_counts(room) values (room_hash) on conflict do nothing;
    return null;
  end if;
  if jsonb_array_length(new.data->'players') <> 2 then return null; end if;
  if jsonb_array_length(old.data->'players') = 1 then
    update warlord_chess.room_counts set paired_at = now() where room = room_hash and paired_at is null;
  end if;
  game := new.data->'gameState';
  if game->>'gamePhase' = 'hero_selection' then return null; end if;
  if game->>'actionCount' is not distinct from old.data#>>'{gameState,actionCount}'
      and game->>'gamePhase' is not distinct from old.data#>>'{gameState,gamePhase}' then return null; end if;
  game_key := room_hash || '/' || (game->>'roundId');
  moves_now := jsonb_array_length(game->'moveHistory');
  if game->>'gamePhase' = 'game_over' then outcome := coalesce(game->>'winner', 'draw'); end if;

  -- Starting and ending on the same action is possible. A pre-move surrender
  -- never creates a record. After undo to zero keep the existing match.
  if (game->>'actionCount')::int = 1 and new.data#>>'{turns,0,type}' in ('move','skill') then
    insert into warlord_chess.match_stats(mode, match_key, red, black, moves)
    values ('online', game_key, game#>>'{players,0,hero,id}', game#>>'{players,1,hero,id}', moves_now)
    on conflict do nothing;
  end if;
  update warlord_chess.match_stats
    set moves = moves_now, result = outcome,
        seconds = case when outcome is not null then greatest(0,round(extract(epoch from now()-started_at)))::integer end
    where mode = 'online' and match_key = game_key and result is null and (moves <> moves_now or outcome is not null);
  return null;
exception when others then
  raise warning 'Room metrics unavailable (%)', sqlstate;
  return null;
end $$;
revoke execute on function warlord_chess.record_room_stats() from public, anon, authenticated;
create or replace trigger count_online_games after insert or update of data on warlord_chess.rooms
  for each row execute function warlord_chess.record_room_stats();

create or replace view warlord_chess.stats_live with (security_invoker=true) as
with rooms as (
  select data#>>'{gameState,gamePhase}' as phase,
    (select count(*) from jsonb_array_elements(data->'players') p
     where p->>'isConnected' = 'true' and (p->>'lastSeen')::bigint >= extract(epoch from now())*1000-45000) as seats,
    exists(select from warlord_chess.match_stats m where m.mode = 'online' and m.result is null and
      m.match_key = encode(sha256(convert_to('room:' || r.id,'UTF8')),'hex') || '/' || (data#>>'{gameState,roundId}')) as started
  from warlord_chess.rooms r where expires_at > now()
)
select (select count(distinct visitor) from warlord_chess.activity_days
        where last_seen >= now()-interval '90 seconds') as online_visitors,
  count(*) filter (where phase='playing' and started and seats=2) as playing_rooms,
  count(*) filter (where phase='playing' and started and seats<2) as disconnected_rooms,
  count(*) filter (where seats>0 and not started and phase<>'game_over') as waiting_rooms
from rooms;

create or replace view warlord_chess.stats_modes with (security_invoker=true) as
select (started_at at time zone 'Asia/Shanghai')::date as day, mode,
  count(*) as started, count(result) as finished,
  round(100.0*count(result)/count(*),1) as completion_pct,
  round(avg(seconds),1) as avg_seconds, round(avg(moves) filter (where result is not null),1) as avg_moves,
  count(*) filter(where human=result) as human_wins,
  round(100.0*count(*) filter(where human=result)/nullif(count(human),0),1) as success_pct
from warlord_chess.match_stats group by 1,2;

create or replace view warlord_chess.stats_daily with (security_invoker=true) as
with dates as (
  select (now() at time zone 'Asia/Shanghai')::date - n as day from generate_series(0,89) n
), visits as (
  select day,count(*) as visitors, count(*) filter (where played) as dau
  from warlord_chess.activity_days group by day
), games as (
  select day, sum(started) as started,sum(finished) as finished,
    sum(started) filter(where mode='online') as online_games,
    sum(started) filter(where mode='local') as local_games,
    sum(started) filter(where mode='ai') as free_ai,
    sum(started) filter(where mode='campaign') as attempts,
    sum(human_wins) filter(where mode='campaign') as clears
  from warlord_chess.stats_modes group by day
), rooms as (
  select (created_at at time zone 'Asia/Shanghai')::date as day,count(*) as created,count(paired_at) as paired
  from warlord_chess.room_counts group by 1
)
select day,coalesce(visitors,0) as visitors, coalesce(dau,0) as dau,
  (select count(distinct visitor) from warlord_chess.activity_days a where a.played and a.day between d.day-6 and d.day) as wau,
  (select count(distinct visitor) from warlord_chess.activity_days a where a.played and a.day between d.day-29 and d.day) as mau,
  coalesce(created,0) as created_rooms, coalesce(paired,0) as paired_rooms,
  coalesce(started,0) as started, coalesce(finished,0) as finished,
  coalesce(online_games,0) as online_games, coalesce(local_games,0) as local_games, coalesce(free_ai,0) as free_ai,
  coalesce(attempts,0) as campaign_attempts, coalesce(clears,0) as campaign_clears,
  round(100.0*clears/nullif(attempts,0),1) as campaign_success_pct
from dates d left join visits using(day) left join games using(day) left join rooms using(day)
where day >= (select min(start_day) from (values
  ((select min(day) from warlord_chess.activity_days)),
  ((select min(day) from warlord_chess.stats_modes)),
  ((select min(day) from rooms)),
  ((now() at time zone 'Asia/Shanghai')::date)) b(start_day))
order by day desc;

create or replace view warlord_chess.stats_heroes with (security_invoker=true) as
select (started_at at time zone 'Asia/Shanghai')::date as day,mode,hero,
  count(*) as picks, count(result) as finished, count(*) filter(where result=side) as wins,
  count(*) filter(where result='draw') as draws,
  round(100.0*count(*) filter(where result=side)/nullif(count(result),0),1) as win_pct,
  round(100.0*count(*)/sum(count(*)) over (
    partition by (started_at at time zone 'Asia/Shanghai')::date,mode
  ),1) as pick_pct
from warlord_chess.match_stats cross join lateral (values ('red', red),('black', black)) seats(side,hero)
where human is null or human=side group by 1,2,3;

create or replace view warlord_chess.stats_campaign with (security_invoker=true) as
select (started_at at time zone 'Asia/Shanghai')::date as day, red as hero,black as boss,difficulty,
  count(*) as attempts,count(result) as finished,count(*) filter(where result='red') as wins,
  round(100.0*count(*) filter(where result='red')/count(*),1) as success_pct
from warlord_chess.match_stats where mode='campaign' group by 1,2,3,4;
create or replace view warlord_chess.stats_retention with (security_invoker=true) as
with cohorts as (
  select visitor,min(day) as first_day from warlord_chess.activity_days where played group by visitor
)
select first_day, count(*) as new_players,
  case when first_day < (now() at time zone 'Asia/Shanghai')::date then
    round(100.0*count(d1.visitor)/count(*),1) end as day1_pct,
  case when first_day+7 <= (now() at time zone 'Asia/Shanghai')::date then
    round(100.0*count(d7.visitor)/count(*),1) end as day7_pct
from cohorts c
left join warlord_chess.activity_days d1 on d1.visitor=c.visitor and d1.day=first_day+1 and d1.played
left join warlord_chess.activity_days d7 on d7.visitor=c.visitor and d7.day=first_day+7 and d7.played
group by first_day order by first_day desc;
revoke all on warlord_chess.stats_live, warlord_chess.stats_modes, warlord_chess.stats_daily,
  warlord_chess.stats_heroes, warlord_chess.stats_campaign, warlord_chess.stats_retention from public, anon, authenticated;

-- Short-lived dashboard sessions. No player credentials or email addresses.
create table if not exists warlord_chess.admin_sessions (
  token_hash text primary key,
  expires_at timestamptz not null default (now() + interval '30 minutes')
);
alter table warlord_chess.admin_sessions enable row level security;
revoke all on warlord_chess.admin_sessions from public, anon, authenticated;
