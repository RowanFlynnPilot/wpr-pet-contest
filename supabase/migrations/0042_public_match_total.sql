-- The public money counter never showed a sponsor match (found Dec. 5, 2026).
--
-- contest_stats.match_cents (0024) calls sponsor_match_cents(). A view reads
-- its tables as its owner, but Postgres checks EXECUTE on a function a view
-- calls against the session using the view. 0024 revoked the function from
-- anon and granted it back only to authenticated and service_role, so an anon
-- select of match_cents failed with 42501, the front end took that for "column
-- not shipped yet" and fell back to the list without it, and the counter left
-- the match out of the shelters' total. The tests read the view as the owner,
-- so none of them saw it.
--
-- The fix is the one grant. sponsor_match_cents returns a single sum for a
-- contest: the figure contest_stats already publishes, built from
-- sponsor_matches (public since 0024) and net sales (public as gross_cents).
-- It is security definer, so anon still holds nothing on votes, and it takes
-- no input but a contest id. Nothing else changes; PUBLIC stays revoked.

grant execute on function sponsor_match_cents(uuid) to anon;
