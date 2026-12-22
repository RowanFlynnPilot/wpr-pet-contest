-- 0043: the newsroom's clock is a setting.
--
-- Every function that reads a wall clock was written 'America/Chicago': the
-- day a free vote counts toward, the hour its reminder goes, the 7 a.m. the
-- "last day" emails wait for, and the times the health checks and refusals
-- quote. Right for Wausau, wrong for a newsroom anywhere else: its free vote
-- would turn over at somebody else's midnight.
--
-- One row holds the zone. It is Central until someone sets it, so a contest
-- that ran before this migration reads exactly as it did.
--
--   select set_newsroom_time_zone('America/Denver');
--
-- scripts/setup.mjs runs that from the newsroom's entry (web/src/newsrooms.js,
-- timeZone), and sets NEWSROOM_TIME_ZONE on the functions to match; the site
-- reads the same entry.
--
-- It refuses while entries or voting are open: free votes already cast carry
-- the day they were counted on, and moving midnight under them would let an
-- address vote twice in one day or lock it out of the next.

create table newsroom_settings (
  only_row   boolean primary key default true check (only_row),
  time_zone  text not null default 'America/Chicago',
  updated_at timestamptz not null default now()
);
insert into newsroom_settings default values;

-- Read through newsroom_time_zone(), written through set_newsroom_time_zone().
alter table newsroom_settings enable row level security;
revoke all on newsroom_settings from public, anon, authenticated, service_role;

create function newsroom_time_zone() returns text
  language sql stable security definer set search_path = public, pg_temp
as $$
  select time_zone from newsroom_settings
$$;

create function set_newsroom_time_zone(p_zone text) returns text
  language plpgsql security definer set search_path = public, pg_temp
as $$
declare
  v_zone text;
begin
  select name into v_zone from pg_timezone_names where name = btrim(p_zone);
  if v_zone is null then
    raise exception 'Not a time zone: %. Use a name like America/Denver.', coalesce(p_zone, '(none)') using errcode = 'WP400';
  end if;
  if exists (select 1 from contests where status in ('submissions_open', 'voting')) then
    raise exception 'The clock cannot change while a contest is taking entries or votes.' using errcode = 'WP400';
  end if;
  update newsroom_settings set time_zone = v_zone, updated_at = now();
  return v_zone;
end;
$$;

-- Internal: the functions below call the first as their owner, and the
-- second is run by the person setting the copy up, as the database owner.
revoke all on function newsroom_time_zone(), set_newsroom_time_zone(text)
  from public, anon, authenticated, service_role;

-- It reads a table now, so it is no longer a pure function of its argument.
-- Nothing indexes it: free_votes stores vote_day as a column.
alter function free_vote_day(timestamptz) stable;

-- Rewrite every function of ours that names the zone, from its definition as
-- it stands (the latest of each: contest_health alone has six), changing
-- only the literal. create or replace keeps owner, grants and settings.
do $$
declare
  f record;
  n int := 0;
begin
  for f in
    select p.oid
    from pg_proc p
    where p.pronamespace = 'public'::regnamespace
      and p.prokind = 'f'
      and p.prosrc like '%''America/Chicago''%'
      and not exists (select 1 from pg_depend d where d.objid = p.oid and d.deptype = 'e')
  loop
    execute replace(pg_get_functiondef(f.oid), '''America/Chicago''', 'public.newsroom_time_zone()');
    n := n + 1;
  end loop;
  if n = 0 then
    raise exception '0043: found no function to rewrite; the zone literal has moved';
  end if;
  if exists (
    select 1 from pg_proc p
    where p.pronamespace = 'public'::regnamespace and p.prosrc like '%America/Chicago%'
  ) then
    raise exception '0043: a function still names America/Chicago';
  end if;
end;
$$;

comment on function chicago_morning(timestamptz) is
  '7 a.m. on that day in the newsroom''s zone (newsroom_time_zone). The name is from when that was always Central.';
