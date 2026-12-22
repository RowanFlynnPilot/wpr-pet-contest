-- Run with: supabase test db
--
-- The newsroom's clock (0043). Central until it is set, so every contest
-- before it reads as it did; set, the free-vote day, the morning the "last
-- day" emails wait for and every quoted time follow it. Only the person
-- setting the copy up can change it, and never while a contest is running.

create extension if not exists pgtap with schema extensions;

begin;
select plan(14);

-- ------------------------------------------------------------- the default --
select is(newsroom_time_zone(), 'America/Chicago', 'the clock is Central until someone sets it');
select ok(free_vote_day('2026-11-02 05:30+00') = '2026-11-01'
          and free_vote_day('2026-11-02 06:30+00') = '2026-11-02',
  'and the free-vote day still turns over at midnight Central');

select is_empty(
  $$ select p.proname::text from pg_proc p
     where p.pronamespace = 'public'::regnamespace and p.prosrc like '%America/Chicago%' $$,
  'no function of ours names a zone: each asks newsroom_time_zone()');
select results_eq(
  $$ select distinct p.proname::text collate "default" from pg_proc p
     where p.pronamespace = 'public'::regnamespace and p.prosrc like '%newsroom_time_zone()%' order by 1 $$,
  $$ values ('chicago_morning'), ('contest_health'), ('erase_personal_data'), ('free_vote_day'), ('free_vote_device_status'),
            ('free_vote_record'), ('free_vote_reminder_queue'), ('settle_sprint'), ('start_last_chance') $$,
  'the nine that read a wall clock were rewritten');

-- -------------------------------------------------------------- the setter --
-- The seed contest is taking entries.
select throws_ok(
  $$ select set_newsroom_time_zone('America/Denver') $$,
  'WP400', 'The clock cannot change while a contest is taking entries or votes.',
  'the clock cannot move under a running contest');

update contests set status = 'complete';

select throws_ok($$ select set_newsroom_time_zone('Mountain') $$, 'WP400', null, 'a made-up zone is refused');
select throws_ok($$ select set_newsroom_time_zone(null) $$, 'WP400', null, 'and so is none');
select is(set_newsroom_time_zone(' America/Los_Angeles '), 'America/Los_Angeles', 'between contests it is set, trimmed');
select is(newsroom_time_zone(), 'America/Los_Angeles', 'and read back');
select is((select count(*)::int from newsroom_settings), 1, 'there is one clock');

-- ------------------------------------------------------------ what follows --
select ok(free_vote_day('2026-11-02 06:30+00') = '2026-11-01'
          and free_vote_day('2026-11-02 08:30+00') = '2026-11-02',
  'the free-vote day now turns over at midnight Pacific');
select is(chicago_morning('2026-12-04 20:00+00'), '2026-12-04 15:00+00'::timestamptz,
  'and the morning the last-day emails wait for is 7 a.m. Pacific');

-- ------------------------------------------------------------------ access --
select ok(
  not has_function_privilege('anon', 'public.set_newsroom_time_zone(text)', 'EXECUTE')
  and not has_function_privilege('authenticated', 'public.set_newsroom_time_zone(text)', 'EXECUTE')
  and not has_function_privilege('service_role', 'public.set_newsroom_time_zone(text)', 'EXECUTE'),
  'no API role can move the clock');
select ok(
  not has_table_privilege('anon', 'public.newsroom_settings', 'SELECT, INSERT, UPDATE, DELETE')
  and not has_table_privilege('authenticated', 'public.newsroom_settings', 'SELECT, INSERT, UPDATE, DELETE')
  and not has_table_privilege('service_role', 'public.newsroom_settings', 'SELECT, INSERT, UPDATE, DELETE'),
  'and none reads or writes the setting directly');

select * from finish();
rollback;
