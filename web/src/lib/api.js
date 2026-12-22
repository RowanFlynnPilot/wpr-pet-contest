// Every public read and write. Rules that are easy to break by accident:
//   * entries: explicit columns only (anon has column-level grants, so '*'
//     fails), and always .eq('status', 'approved') even though RLS filters too.
//   * entry_round_totals: always filtered by round. Totals reset every round.
//   * PostgREST caps a response at 1000 rows; page anything that can grow.
import { supabase } from './supabase.js'
import { SUPABASE_URL } from './env.js'
import { NEWSROOM } from '../config.js'

const CONTEST_COLS =
  'id, year, name, status, beneficiary_split_pct, submissions_open_at, submissions_close_at, bracket_size, bracket_round_hours'
const CONTEST_FREE_COLS = `${CONTEST_COLS}, free_vote_enabled, free_vote_paused_at`
const CONTEST_BASE_COLS = 'id, year, name, status, beneficiary_split_pct, submissions_open_at, submissions_close_at'
const ENTRY_COLS =
  'id, contest_id, pet_name, species, town, caption, photo_path, thumb_path, shelter_id, seed, created_at, goal_votes, profile_nickname, profile_favorite, profile_trick'
const ENTRY_BASE_COLS = 'id, contest_id, pet_name, species, town, photo_path, shelter_id, seed, created_at'
const ROUND_COLS = 'id, contest_id, seq, kind, status, opens_at, closes_at, resolved_at'
const MATCHUP_COLS = 'id, round_id, slot, entry_a_id, entry_b_id, winner_entry_id'

const PAGE = 1000

// A view or column the backend has not shipped yet. The page shows an empty
// state rather than an error for these.
export function isUnavailable(error) {
  if (!error) return false
  return (
    ['PGRST205', 'PGRST204', '42P01', '42703', '42501'].includes(error.code) ||
    /does not exist|schema cache|permission denied/i.test(error.message || '')
  )
}

function need() {
  if (!supabase) throw new Error('The contest is not connected to its database yet.')
  return supabase
}

async function rows(query) {
  const { data, error } = await query
  if (error) throw error
  return data ?? []
}

async function optional(query, empty) {
  const { data, error } = await query
  if (error) {
    if (isUnavailable(error)) return empty
    throw error
  }
  return data ?? empty
}

async function fetchAll(build) {
  const out = []
  for (let from = 0; ; from += PAGE) {
    const data = await rows(build().range(from, from + PAGE - 1))
    out.push(...data)
    if (data.length < PAGE) return out
  }
}

async function withFallback(run, cols, baseCols) {
  try {
    return await run(cols)
  } catch (e) {
    if (isUnavailable(e)) return run(baseCols)
    throw e
  }
}

const CONTEST_COL_SETS = [
  `${CONTEST_FREE_COLS}, shelter_goal_cents, sprints_enabled, finale_at, finale_url, last_chance_enabled`,
  `${CONTEST_FREE_COLS}, shelter_goal_cents, sprints_enabled, finale_at, finale_url`,
  `${CONTEST_FREE_COLS}, shelter_goal_cents, sprints_enabled`,
  `${CONTEST_FREE_COLS}, shelter_goal_cents`,
  CONTEST_FREE_COLS,
  CONTEST_COLS,
  CONTEST_BASE_COLS,
]

export async function fetchContests() {
  const db = need()
  // Newest columns first; a backend a few migrations behind still loads.
  for (const [i, cols] of CONTEST_COL_SETS.entries()) {
    try {
      return await rows(db.from('contests').select(cols).order('year', { ascending: false }))
    } catch (e) {
      if (!isUnavailable(e) || i === CONTEST_COL_SETS.length - 1) throw e
    }
  }
}

export function fetchRounds(contestId) {
  const run = (cols) => rows(need().from('rounds').select(cols).eq('contest_id', contestId).order('seq'))
  // overtime_closes_at: Last Chance (0032), where the backend has it.
  return withFallback(run, `${ROUND_COLS}, overtime_closes_at`, ROUND_COLS)
}

// Last Chance's snapshot (0032): places 1 to bracket_size + 4 when it
// started, and which of them race. Empty where the table is missing.
export function fetchLastChance(roundId) {
  return optional(need().from('last_chance_field').select('entry_id, place, pool').eq('round_id', roundId).order('place'), [])
}

export function fetchShelters(contestId) {
  return optional(need().from('shelters').select('id, name, url, logo_path').eq('contest_id', contestId).order('name'), [])
}

export function fetchPacks(contestId) {
  return optional(
    need()
      .from('vote_packs')
      .select('id, slug, label, votes, cents, sort, featured')
      .eq('contest_id', contestId)
      .eq('active', true)
      .order('sort'),
    [],
  )
}

export function fetchBonusWindows(contestId) {
  return optional(
    need()
      .from('bonus_windows')
      .select('id, starts_at, ends_at, multiplier, label, sponsor_name, sponsor_url')
      .eq('contest_id', contestId)
      .order('starts_at'),
    [],
  )
}

// Sponsor matches: "X matches every vote pack from 6 to 7 p.m., up to $500."
export function fetchAllSponsorMatches() {
  return optional(
    need()
      .from('sponsor_matches')
      .select('id, contest_id, starts_at, ends_at, ratio, cap_cents, sponsor_name, sponsor_url')
      .order('starts_at'),
    [],
  )
}

// Every contest's windows (a handful a year), so the page can ask for them
// alongside the contest list instead of after it: a Double Votes bar that
// lands after the page has painted shoves everything below it down.
export function fetchAllBonusWindows() {
  return optional(
    need()
      .from('bonus_windows')
      .select('id, contest_id, starts_at, ends_at, multiplier, label, sponsor_name, sponsor_url')
      .order('starts_at')
      .limit(500),
    [],
  )
}

// match_cents (sponsor matches, 0024) rides along where the backend has it:
// the counter adds it to the shelters' share.
const STATS_COLS = 'contest_id, entries, votes, gross_cents, shelter_cents, beneficiary_split_pct'
export async function fetchStats(contestId) {
  const run = (cols) => optional(need().from('contest_stats').select(cols).eq('contest_id', contestId).limit(1), null)
  // free_votes (0019) too: "votes cast" counts every vote, paid or free.
  const data = (await run(`${STATS_COLS}, free_votes, match_cents`)) ?? (await run(`${STATS_COLS}, free_votes`)) ?? (await run(STATS_COLS)) ?? []
  return data[0] || null
}

export function fetchEntries(contestId) {
  const db = need()
  const run = (cols) =>
    fetchAll(() =>
      db
        .from('entries')
        .select(cols)
        .eq('contest_id', contestId)
        .eq('status', 'approved')
        .order('created_at')
        .order('id'),
    )
  return withFallback(run, ENTRY_COLS, ENTRY_BASE_COLS)
}

export async function fetchEntry(id) {
  const db = need()
  const run = async (cols) => {
    const data = await rows(db.from('entries').select(cols).eq('id', id).eq('status', 'approved').limit(1))
    return data[0] || null
  }
  return withFallback(run, ENTRY_COLS, ENTRY_BASE_COLS)
}

// A few entries by id, for views that show a handful (the article widget)
// without loading the whole field.
export function fetchEntriesByIds(ids) {
  if (!ids.length) return Promise.resolve([])
  const db = need()
  const run = (cols) => rows(db.from('entries').select(cols).in('id', ids).eq('status', 'approved'))
  return withFallback(run, ENTRY_COLS, ENTRY_BASE_COLS)
}

// The earliest (or newest) `limit` approved entries.
export function fetchEntriesByAge(contestId, limit, { newest = false } = {}) {
  const db = need()
  const run = (cols) =>
    rows(
      db
        .from('entries')
        .select(cols)
        .eq('contest_id', contestId)
        .eq('status', 'approved')
        .order('created_at', { ascending: !newest })
        .order('id')
        .limit(limit),
    )
  return withFallback(run, ENTRY_COLS, ENTRY_BASE_COLS)
}

// Map<entry_id, { votes, free }> for one round. votes is paid plus free;
// free is the free share, shown under the count.
export async function fetchTotals(roundId) {
  const run = (cols) => fetchAll(() => need().from('entry_round_totals').select(cols).eq('round_id', roundId).order('entry_id'))
  const data = await withFallback(run, 'entry_id, votes, free_votes', 'entry_id, votes')
  return new Map(data.map((r) => [r.entry_id, { votes: r.votes, free: r.free_votes || 0 }]))
}

// Map<round_id, Map<entry_id, { votes }>> for several (small) bracket rounds.
export async function fetchTotalsByRound(roundIds) {
  const out = new Map(roundIds.map((id) => [id, new Map()]))
  if (!roundIds.length) return out
  const data = await fetchAll(() =>
    need().from('entry_round_totals').select('round_id, entry_id, votes').in('round_id', roundIds).order('entry_id'),
  )
  for (const r of data) out.get(r.round_id)?.set(r.entry_id, { votes: r.votes })
  return out
}

// Map<entry_id, votes in the last 24 hours> for an open round, behind the
// "climbing" marks (entry_round_momentum, 0027). Empty, not an error, where
// the view is missing or the read fails: the marks are decoration.
export async function fetchMomentum(roundId) {
  try {
    const data = await fetchAll(() => need().from('entry_round_momentum').select('entry_id, votes_24h').eq('round_id', roundId).order('entry_id'))
    return new Map(data.map((r) => [r.entry_id, r.votes_24h]))
  } catch {
    return new Map()
  }
}

// Each pet's votes hour by hour in a round that has opened (entry_round_hourly,
// 0040), for the "race so far" chart: Map<entry_id, [{ t, votes }]>, oldest
// first. Empty, not an error, where the view is missing or the read fails:
// the chart then leaves itself out.
export async function fetchRoundHourly(roundId) {
  try {
    const data = await fetchAll(() => need().from('entry_round_hourly').select('entry_id, hour, votes').eq('round_id', roundId).order('hour').order('entry_id'))
    const out = new Map()
    for (const r of data) {
      if (!out.has(r.entry_id)) out.set(r.entry_id, [])
      out.get(r.entry_id).push({ t: new Date(r.hour).getTime(), votes: r.votes })
    }
    return out
  } catch {
    return new Map()
  }
}

// { packs, votes } bought by readers who came through the owner's links
// (entry_referrals, 0029), or null where the view is missing or the read
// fails: the owner panel then leaves the line out.
export async function fetchReferrals(entryId) {
  try {
    const data = await fetchAll(() => need().from('entry_referrals').select('packs, votes').eq('entry_id', entryId))
    return data[0] ? { packs: data[0].packs, votes: data[0].votes } : { packs: 0, votes: 0 }
  } catch {
    return null
  }
}

// Sprints (0030), cancelled ones included: the page skips them, and the
// rules list what was scheduled.
export function fetchSprints(contestId) {
  return optional(
    need()
      .from('sprints')
      .select('id, contest_id, round_id, label, prize, sponsor_name, sponsor_url, starts_at, ends_at, cancelled_at, settled_at, winner_entry_id, winner_votes')
      .eq('contest_id', contestId)
      .order('starts_at'),
    [],
  )
}

// The top of one sprint: [{ entry_id, votes, place }], live until it is
// settled and the frozen snapshot after.
export function fetchSprintStandings(sprintId, limit = 3) {
  return optional(
    need().from('sprint_standings').select('entry_id, votes, place').eq('sprint_id', sprintId).order('place').limit(limit),
    [],
  )
}

export function fetchMatchups(roundIds) {
  if (!roundIds.length) return Promise.resolve([])
  return rows(need().from('matchups').select(MATCHUP_COLS).in('round_id', roundIds).order('slot'))
}

// The live feed, with each pack's cheer where the backend has them (0033).
export async function fetchActivity(roundId) {
  const run = (cols) =>
    optional(
      need().from('recent_activity').select(cols).eq('round_id', roundId).order('confirmed_at', { ascending: false }).limit(10),
      null,
    )
  const base = 'round_id, entry_id, votes, bonus_multiplier, confirmed_at'
  return (await run(`${base}, cheer, cheer_name`)) ?? (await run(base)) ?? []
}

// A pet's cheers across the contest, newest first (entry_cheers, 0033).
export function fetchCheers(entryId, limit = 8) {
  return optional(
    need()
      .from('entry_cheers')
      .select('cheer_id, cheer, cheer_name, votes, confirmed_at')
      .eq('entry_id', entryId)
      .order('confirmed_at', { ascending: false })
      .limit(limit),
    [],
  )
}

export function fetchSideAwards(contestId) {
  return optional(
    need().from('side_awards').select('contest_id, species, entry_id, pet_name, votes').eq('contest_id', contestId),
    [],
  )
}

// Edge functions answer errors as { error: "message for the reader" }.
// `timeoutMs` gives up on a request that has stalled (a weak signal), with
// `timeoutMessage` for the reader; without it the browser waits forever.
export async function callFunction(name, { json, form, token, timeoutMs, timeoutMessage } = {}) {
  if (!SUPABASE_URL) throw new Error('The contest is not connected yet. Please try again later.')
  const headers = {}
  let body = form
  if (json) {
    headers['Content-Type'] = 'application/json'
    body = JSON.stringify(json)
  }
  if (token) headers.Authorization = `Bearer ${token}`
  let res
  const ctrl = timeoutMs ? new AbortController() : null
  const timer = ctrl ? setTimeout(() => ctrl.abort(), timeoutMs) : null
  try {
    res = await fetch(`${SUPABASE_URL}/functions/v1/${name}`, { method: 'POST', headers, body, signal: ctrl?.signal })
  } catch {
    if (ctrl?.signal.aborted) {
      const err = new Error(timeoutMessage || 'That took too long. Check your connection and try again.')
      err.timeout = true
      throw err
    }
    throw new Error("We couldn't reach the contest server. Check your connection and try again.")
  } finally {
    clearTimeout(timer)
  }
  let payload = null
  try {
    payload = await res.json()
  } catch {
    payload = null
  }
  if (!res.ok) {
    const message =
      payload?.error || payload?.message || `Something went wrong on our end (error ${res.status}). Please try again.`
    const err = new Error(message)
    err.status = res.status
    throw err
  }
  return payload
}

// A 2048px JPEG is about 600 KB; past 90 seconds the upload is stuck, not slow.
export const submitEntry = (form) =>
  callFunction('submit-entry', {
    form,
    timeoutMs: 90000,
    timeoutMessage:
      'The upload is taking too long, which usually means a weak signal. Please try again on Wi-Fi. If both tries go through, an editor will remove the extra one.',
  })
// Acting on a link from an email: an owner's goal or opt-out, a buyer's unsubscribe.
export const callLinks = (action, json) => callFunction('links', { json: { action, ...json } })
export const createCheckout = (json) => callFunction('create-checkout', { json })
// Settles a toy intent on the mock API; see MOCK_CHECKOUT.
export const mockPay = (id) => callFunction('mock-pay', { json: { id } })

// The newsroom's featured adoptable pet (newsrooms.js, featuredAdoptable);
// none for a newsroom without an adoption tool. Cross-promotion only; any
// failure hides it.
const ADOPTABLE_URL = NEWSROOM.featuredAdoptable || null

export async function fetchFeaturedAdoptable() {
  if (!ADOPTABLE_URL) return null
  try {
    const ctrl = new AbortController()
    const timer = setTimeout(() => ctrl.abort(), 6000)
    const res = await fetch(ADOPTABLE_URL, { signal: ctrl.signal })
    clearTimeout(timer)
    if (!res.ok) return null
    const pet = await res.json()
    return pet?.name && pet?.petUrl ? pet : null
  } catch {
    return null
  }
}
