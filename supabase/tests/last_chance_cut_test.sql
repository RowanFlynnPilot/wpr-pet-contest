-- Run with: supabase test db
--
-- The owner emails' "cut for the bracket" (0041): with Last Chance on, the
-- cut is one place higher, so the pet in the last bracket place is told it is
-- short of the bracket, not above the cut.

create extension if not exists pgtap with schema extensions;

begin;
select plan(2);

insert into contests (id, year, name, beneficiary_split_pct, submissions_open_at,
                      submissions_close_at, status, bracket_size, bracket_round_hours, last_chance_enabled)
values ('4c000000-0000-0000-0000-0000000000c1', 2141, 'Cut', 50,
        now() - interval '12 days', now() - interval '5 days', 'voting', 2, 48, true);
insert into entries (id, contest_id, pet_name, species, owner_name, owner_email, town,
                     photo_path, status, rights_accepted_at, moderated_at, created_at)
values ('4c000000-0000-0000-0000-000000000091', '4c000000-0000-0000-0000-0000000000c1', 'Ivy', 'dog', 'I', 'ivy@example.com', 'Wausau', 'c/i.jpg', 'approved', now(), now() - interval '5 days', now() - interval '8 days'),
       ('4c000000-0000-0000-0000-000000000092', '4c000000-0000-0000-0000-0000000000c1', 'Jax', 'dog', 'J', 'jax@example.com', 'Wausau', 'c/j.jpg', 'approved', now(), now() - interval '5 days', now() - interval '7 days'),
       ('4c000000-0000-0000-0000-000000000093', '4c000000-0000-0000-0000-0000000000c1', 'Kit', 'dog', 'K', 'kit@example.com', 'Wausau', 'c/k.jpg', 'approved', now(), now() - interval '5 days', now() - interval '6 days');
-- Day four of seven: past the midpoint, so the halfway note is owed.
insert into rounds (id, contest_id, seq, kind, status, opens_at, closes_at)
values ('4c000000-0000-0000-0000-000000000001', '4c000000-0000-0000-0000-0000000000c1', 1, 'open', 'open',
        now() - interval '4 days', now() + interval '3 days');
insert into votes (round_id, entry_id, quantity, amount_cents, buyer_email, stripe_payment_intent_id, status, confirmed_at)
values ('4c000000-0000-0000-0000-000000000001', '4c000000-0000-0000-0000-000000000091', 50, 4000, 'a@example.com', 'pi_cut_i', 'succeeded', now()),
       ('4c000000-0000-0000-0000-000000000001', '4c000000-0000-0000-0000-000000000092', 30, 2400, 'b@example.com', 'pi_cut_j', 'succeeded', now()),
       ('4c000000-0000-0000-0000-000000000001', '4c000000-0000-0000-0000-000000000093', 10, 800,  'c@example.com', 'pi_cut_k', 'succeeded', now());

select results_eq(
  $$ select q.pet_name, q.rank, q.cut_margin from notification_queue(500) q
     where q.kind = 'nurture_halfway' and q.round_id = '4c000000-0000-0000-0000-000000000001' order by q.rank $$,
  $$ values ('Ivy'::text, 1, 20), ('Jax', 2, -21), ('Kit', 3, -41) $$,
  'with Last Chance on, only the places that qualify outright are above the cut');

update contests set last_chance_enabled = false where id = '4c000000-0000-0000-0000-0000000000c1';
select results_eq(
  $$ select q.pet_name, q.rank, q.cut_margin from notification_queue(500) q
     where q.kind = 'nurture_halfway' and q.round_id = '4c000000-0000-0000-0000-000000000001' order by q.rank $$,
  $$ values ('Ivy'::text, 1, 40), ('Jax', 2, 20), ('Kit', 3, -21) $$,
  'with it off, the cut is the bracket size, as before');

select * from finish();
rollback;
