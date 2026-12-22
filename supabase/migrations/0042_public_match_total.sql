-- The public counter could never read the sponsor match. contest_stats
-- (0024) computes match_cents by calling sponsor_match_cents(), and Postgres
-- checks EXECUTE on a function in a view against whoever reads the view, not
-- its owner. 0024 grants that function to authenticated and service_role
-- only, so every anon read naming match_cents was refused (42501, a 401
-- through the API) and the front end fell back to the columns without it:
-- a Match Hour's money would have been missing from the public counter, the
-- pet pages and the share images, and shown only to signed-in staff.
--
-- The fix keeps anon's function surface as it is (access_test pins it to
-- is_admin and round_label): the view sums the match itself, with the view
-- owner's rights on the tables, as it already does for sales and free votes.
-- The sum is sponsor_match_cents() word for word; engagement_test holds the
-- two to the same figure. Same columns, same order, same types.

create or replace view contest_stats as
  select c.id as contest_id,
         c.year,
         c.beneficiary_split_pct,
         (select count(*) from entries e
          where e.contest_id = c.id and e.status = 'approved')::int as entries,
         coalesce(sum(v.quantity), 0)::int                          as votes,
         coalesce(sum(v.amount_cents - v.refunded_cents), 0)::bigint as gross_cents,
         (coalesce(sum(v.amount_cents - v.refunded_cents), 0) * c.beneficiary_split_pct / 100)::bigint as shelter_cents,
         (select count(*) from free_votes f join rounds fr on fr.id = f.round_id
          where fr.contest_id = c.id and f.status = 'counted')::int as free_votes,
         (select coalesce(sum(least(m.cap_cents, floor(m.ratio * s.net_cents)::bigint)), 0)::bigint
          from sponsor_matches m
          cross join lateral (
            select coalesce(sum(mv.amount_cents - mv.refunded_cents), 0)::bigint as net_cents
            from votes mv
            join rounds mr on mr.id = mv.round_id
            where mr.contest_id = m.contest_id and mv.status = 'succeeded'
              and mv.created_at >= m.starts_at and mv.created_at < m.ends_at
          ) s
          where m.contest_id = c.id) as match_cents
  from contests c
  left join rounds r on r.contest_id = c.id
  left join votes v  on v.round_id = r.id and v.status = 'succeeded'
  where c.status <> 'draft'
  group by c.id;

-- Replaced: restated.
grant select on contest_stats to anon, authenticated, service_role;
