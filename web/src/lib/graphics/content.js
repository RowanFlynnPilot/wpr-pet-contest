// What each graphic says, decided without drawing anything. Copy rules:
//   * "vote packs", never "donation" (buyers receive something of value)
//   * vote counts are always this round's: totals reset every round
//   * the public sees the pet, never the owner: entries here carry only the
//     public columns (pet_name, town, photo_path, seed)
import { NEWSROOM } from '../../config.js'
import { TIME_ZONE, andList, apDate, apDateTime, apTime, fmtMoney, plural } from '../format.js'
import { climbers, isUpset, matchupStanding, votesToPass } from '../rank.js'
import { windowTitle } from '../bonus.js'
import { sprintParts } from '../sprints.js'
import { bracketSeedOrder, bracketSkeleton, finalSeq, roundLabel, roundShortLabel } from '../rounds.js'
import { clubLabel } from '../milestones.js'

const done = (r) => r && (r.status === 'resolved' || r.status === 'closed')
const bySeq = (a, b) => a.seq - b.seq
const future = (v, now) => v && new Date(v).getTime() > now

// "Half of every vote pack goes to Moments Foster Care": the split, and the
// shelters by name once Setup has them.
export function shelterLine(pct, names = []) {
  const n = Number(pct)
  const who = andList(names.filter(Boolean)) || 'local animal shelters'
  return n === 50 ? `Half of every vote pack goes to ${who}` : n > 0 ? `${n}% of every vote pack goes to ${who}` : `Every vote pack helps ${who}`
}

// The badge on a vote count: "Open Round", "Sweet 16", "Elite 8".
export const votesBadge = (seq, bracketSize = 16) => (seq === 1 ? 'Open Round' : roundShortLabel(seq, bracketSize))

// No-break spaces inside "8 p.m." and "Oct. 17", so a wrap never strands
// "p.m." on a line of its own.
const MONTHS = /\b(Jan\.|Feb\.|March|April|May|June|July|Aug\.|Sept\.|Oct\.|Nov\.|Dec\.) (\d)/g
export const glue = (s) => (s == null ? s : String(s).replace(/ (a\.m\.|p\.m\.)/g, ' $1').replace(MONTHS, '$1 $2'))
const closes = (at) => glue(`Voting closes ${apDateTime(at)}`)

// ---------------------------------------------------------------- owners

// The owner's share image, by phase. `state` is the pet's entryStates() row
// once a bracket exists (status unseeded | alive | out | champion).
//   tone: vote | cheer (advanced) | thanks (out) | champion
//   urlLead: the words before the contest's address ("Vote at", or
//   "Follow along at" once this pet can no longer be voted for)
// lastChance: during Last Chance (lib/lastChance.js), { inPool, place } for
// this pet; the round then carries Last Chance's close.
export function ownerCopy({ name, phase, round, nextRound, state, seed, bracketSize = 16, year, contestName, opensAt, now = Date.now(), lastChance = null }) {
  const pet = String(name || 'this pet').trim()
  const label = round ? roundLabel(round.seq, bracketSize) : null
  const base = { kicker: contestName || `Cutest Pet in ${NEWSROOM.region}`, showVotes: false, votesLabel: null, closesAt: null, urlLead: 'Vote at' }
  const thanks = (urlLead = 'Follow along at') => {
    if (state?.status === 'out' && state.label) {
      return { ...base, urlLead, tone: 'thanks', headline: `What a run, ${pet}!`, detail: `Made it to the ${state.label}` }
    }
    return { ...base, urlLead, tone: 'thanks', headline: `Thanks for cheering on ${pet}!`, detail: null }
  }

  if (phase === 'complete') {
    if (state?.status === 'champion') {
      return { ...base, urlLead: 'Results at', tone: 'champion', headline: `${year ? `${year} ` : ''}Champion`, detail: 'Thank you to everyone who voted!' }
    }
    return thanks('Results at')
  }

  // Last Chance: racing for the last seed, already in, or finished.
  if (lastChance && round?.mainClosesAt && (phase === 'voting' || phase === 'counting')) {
    if (lastChance.inPool) {
      if (phase === 'counting') {
        return { ...base, urlLead: 'Results at', tone: 'vote', headline: `Thanks for voting for ${pet}!`, detail: 'Last Chance has closed. Results are being finalized.' }
      }
      return {
        ...base,
        kicker: 'Last Chance',
        tone: 'vote',
        headline: `Last Chance for ${pet}`,
        detail: closes(round.closes_at),
        closesAt: round.closes_at,
        showVotes: true,
        votesLabel: 'Open Round',
      }
    }
    if (lastChance.place != null && lastChance.place < bracketSize) {
      return { ...base, urlLead: 'Follow along at', tone: 'cheer', headline: `${pet} made the bracket!`, detail: `Finished No. ${lastChance.place} in the Open Round.` }
    }
    return thanks()
  }

  if (phase === 'voting' || phase === 'counting') {
    const inRound = round?.seq === 1 || (state?.status === 'alive' && state.seq === round?.seq)
    if (!inRound) return thanks()
    if (phase === 'counting') {
      return { ...base, urlLead: 'Results at', tone: 'vote', headline: `Thanks for voting for ${pet}!`, detail: 'Voting has closed. Results are being finalized.' }
    }
    return {
      ...base,
      tone: 'vote',
      headline: `Vote for ${pet} in the ${label}`,
      detail: closes(round.closes_at),
      closesAt: round.closes_at,
      showVotes: true,
      votesLabel: votesBadge(round.seq, bracketSize),
    }
  }

  if (phase === 'intermission' && round) {
    const next = nextRound ? roundLabel(nextRound.seq, bracketSize) : roundLabel(round.seq + 1, bracketSize)
    const opens = nextRound && future(nextRound.opens_at, now) ? glue(`opens ${apDate(nextRound.opens_at)}`) : 'opens soon'
    if (round.seq === 1) {
      if (seed == null) return thanks()
      return { ...base, tone: 'cheer', headline: `${pet} made the bracket!`, detail: `Seed ${seed}. The ${next} ${opens}.` }
    }
    if (state?.status === 'alive') {
      return { ...base, tone: 'cheer', headline: `${pet} made the ${next}!`, detail: `The ${next} ${opens}.` }
    }
    return thanks()
  }

  // Before voting: entries are open, or closed and waiting for round 1.
  return {
    ...base,
    tone: 'vote',
    headline: `Vote for ${pet}`,
    detail: future(opensAt, now) ? glue(`Voting opens ${apDate(opensAt)}`) : 'Voting opens soon',
  }
}

// ---------------------------------------------------------------- staff

// The open round's leaders. `ranked` is rankOpenRound() output.
export const leaderboardRows = (ranked, n = 10) => ranked.slice(0, n)

// The pets either side of the qualifying line (14 to 20 for a 16 bracket),
// each with the one fact worth posting: how far from the line it is.
export function bubbleRows(ranked, cut = 16, { above = 3, below = 4 } = {}) {
  if (ranked.length <= cut) return null
  const line = ranked[cut - 1]
  const chaser = ranked[cut]
  const rows = ranked.slice(Math.max(0, cut - above), Math.min(ranked.length, cut + below)).map((r) => {
    if (r.rank <= cut) {
      const ahead = r.votes - chaser.votes
      return { ...r, inside: true, note: ahead > 0 ? `${plural(ahead, 'vote')} above the cut` : `Tied with #${cut + 1}, in on the tiebreak` }
    }
    return { ...r, inside: false, note: `${plural(votesToPass(r, line), 'vote')} from the bracket` }
  })
  return { rows, cut }
}

// The bracket round worth posting about: the open one, else the next one
// once its matchups are built, else the last one decided.
export function currentBracketRound(rounds, matchups) {
  const bracket = rounds.filter((r) => r.kind === 'bracket').sort(bySeq)
  const built = new Set(matchups.map((m) => m.round_id))
  return (
    bracket.find((r) => r.status === 'open') ||
    bracket.find((r) => r.status === 'pending' && built.has(r.id)) ||
    [...bracket].reverse().find((r) => done(r) && built.has(r.id)) ||
    null
  )
}

export function matchupCards(matchups, round, totals, byId) {
  const list = matchups.filter((m) => m.round_id === round.id).sort((a, b) => a.slot - b.slot)
  return list.map((m, i) => ({ ...matchupStanding(m, totals, byId), matchup: m, index: i + 1, count: list.length }))
}

// One line under a matchup: who leads and by how much ("X votes behind" is
// the most shareable fact in the contest).
export function matchupLine(st, { status = 'open' } = {}) {
  // A side with an id but no public entry was disqualified or withdrawn (see MatchupCard).
  const name = (side) => side.entry?.pet_name || (side.id ? 'Removed' : 'TBD')
  const lead = st.leader === 'a' ? st.a : st.b
  const trail = st.leader === 'a' ? st.b : st.a
  if (!st.winner && st.a.id && st.b.id && Boolean(st.a.entry) !== Boolean(st.b.entry)) {
    return `${name(st.a.entry ? st.a : st.b)} advances: its opponent is out of the contest`
  }
  if (st.winner) {
    const w = st.winner === st.a.id ? st.a : st.b
    const l = w === st.a ? st.b : st.a
    return `${name(w)} wins, ${fmtPair(w.votes, l.votes)}`
  }
  if (status === 'pending') return 'Both pets start at zero when voting opens'
  if (st.tied) {
    if (!st.a.votes) return 'Tied at zero. The first vote takes the lead.'
    return `Tied at ${fmtN(st.a.votes)}. ${name(lead)} wins ties as the better seed.`
  }
  return `${name(lead)} leads ${name(trail)} by ${plural(lead.votes - trail.votes, 'vote')}`
}

// ---------------------------------------------------------------- moments

// Open matchups where the worse seed leads (lib/rank.js isUpset): the
// underdog, the favorite, and the gap. `cards` is matchupCards() output.
export function upsetCards(cards = []) {
  return cards
    .filter((st) => !st.winner && st.a.entry && st.b.entry && isUpset(st))
    .map((st) => {
      const lead = st.leader === 'a' ? st.a : st.b
      const trail = st.leader === 'a' ? st.b : st.a
      return { st, lead, trail, gap: lead.votes - trail.votes }
    })
}

// A round's last day: null until its close is within 24 hours. One fact
// rides along: the closest matchup, or the pet nearest the bracket line.
//   cards: matchupCards() for a bracket round; bubble: bubbleRows() for the
//   Open Round.
export function closingFacts({ round, label, now = Date.now(), cards = null, bubble = null }) {
  const left = Date.parse(round?.closes_at) - now
  if (!(left > 0) || left > 86400000) return null
  const today = daysUntil(round.closes_at, now) === 0
  let fact = null
  if (cards) {
    const live = cards.filter((st) => !st.winner && st.a.entry && st.b.entry && st.a.votes + st.b.votes > 0)
    const st = live.sort((x, y) => Math.abs(x.a.votes - x.b.votes) - Math.abs(y.a.votes - y.b.votes))[0]
    if (st) {
      const gap = Math.abs(st.a.votes - st.b.votes)
      const pair = `${st.a.entry.pet_name} and ${st.b.entry.pet_name}`
      fact = gap === 0 ? `${pair} are tied at ${fmtN(st.a.votes)}` : `Closest race: ${pair}, ${plural(gap, 'vote')} apart`
    }
  } else if (bubble) {
    const out = bubble.rows.find((r) => !r.inside)
    if (out) fact = `${out.entry.pet_name} is ${out.note}`
  }
  return {
    today,
    headline: today ? 'Last day to vote' : 'Voting closes tomorrow',
    line: glue(`The ${label} closes ${apDateTime(round.closes_at)}`),
    fact,
    closesAt: round.closes_at,
    label,
  }
}

// "Meet the pet": today's pet and the next few, so staff can choose. The
// field in entry order, turned one place a day, so every pet gets a day and
// nobody picks favorites. `among` (ids) narrows it to the pets still in.
export function spotlightPets(entries = [], { now = Date.now(), n = 3, among = null } = {}) {
  const field = entries.filter((e) => !among || among.has(e.id)).sort((a, b) => Date.parse(a.created_at) - Date.parse(b.created_at) || String(a.id).localeCompare(String(b.id)))
  if (!field.length) return []
  const day = Math.round(Date.parse(dayKey(now)) / 86400000)
  const start = ((day % field.length) + field.length) % field.length
  return Array.from({ length: Math.min(n, field.length) }, (_, i) => field[(start + i) % field.length])
}

// The reader's own "Get to know" answers (0026), as short lines. Public
// with the pet, about the pet; never the owner.
export function profileLines(entry) {
  const t = (v) => String(v ?? '').trim()
  return [
    t(entry.profile_nickname) ? `Also answers to ${t(entry.profile_nickname)}` : null,
    t(entry.profile_favorite) ? `Favorite thing: ${t(entry.profile_favorite)}` : null,
    t(entry.profile_trick) ? `Best trick or quirk: ${t(entry.profile_trick)}` : null,
  ].filter(Boolean)
}

// The whole bracket as columns of slots, first round to the final (and the
// champion once there is one). A slot: { entry, seed, state } with state
// in | won | out | empty; a removed pet is an "out" slot with no entry.
export function bracketTree({ bracketSize = 16, rounds = [], matchups = [], byId }) {
  const skeleton = bracketSkeleton(bracketSize, rounds, matchups)
  if (!skeleton.length || !skeleton[0].slots.some(Boolean)) return null
  const cols = skeleton.map((r) => ({
    label: roundShortLabel(r.seq, bracketSize),
    slots: r.slots.flatMap((m) =>
      ['entry_a_id', 'entry_b_id'].map((k) => {
        const id = m?.[k]
        if (!id) return { entry: null, seed: null, state: 'empty' }
        const entry = byId.get(id) || null
        const state = !entry ? 'out' : m.winner_entry_id ? (m.winner_entry_id === id ? 'won' : 'out') : 'in'
        return { entry, seed: entry?.seed ?? null, state }
      }),
    ),
  }))
  const final = skeleton[skeleton.length - 1].slots[0]
  const champ = final?.winner_entry_id ? byId.get(final.winner_entry_id) : null
  if (champ) cols.push({ label: 'Champion', slots: [{ entry: champ, seed: champ.seed ?? null, state: 'won' }] })
  const live = [...skeleton].reverse().find((r) => r.round?.status === 'open') || null
  const left = cols.flatMap((c) => c.slots).filter((s) => s.state === 'in').length
  return {
    cols,
    done: Boolean(champ),
    round: live?.round || null,
    label: live?.label || null,
    sub: champ ? `${champ.pet_name} is the champion` : live ? glue(`${live.label} · voting closes ${apDateTime(live.round.closes_at)}`) : left ? `${plural(left, 'pet')} still in` : null,
  }
}

// The Open Round's biggest climbers over the last day (lib/rank.js
// climbers): the standings rows of the pets that rose most, best first.
// `recent` is Map<entry_id, votes in the last 24 hours>.
export function climberRows(entries, totals, recent, ranked, { n = 5, min = 2 } = {}) {
  const ups = climbers(entries, totals, recent, { min })
  const rows = ranked
    .filter((r) => ups.has(r.entry.id))
    .map((r) => ({ ...r, up: ups.get(r.entry.id), note: `Up ${plural(ups.get(r.entry.id), 'place')} since yesterday` }))
    .sort((a, b) => b.up - a.up || a.rank - b.rank)
    .slice(0, n)
  return rows.length >= 2 ? rows : null
}

// Where the field is from: pets per town, most first. Null for a field too
// small, or from one place, to be worth a post.
export function townRows(entries = [], { n = 8 } = {}) {
  const by = new Map()
  for (const e of entries) {
    const name = String(e.town || '').trim()
    if (!name) continue
    const key = name.toLowerCase()
    by.set(key, { town: by.get(key)?.town || name, count: (by.get(key)?.count || 0) + 1 })
  }
  const all = [...by.values()].sort((a, b) => b.count - a.count || a.town.localeCompare(b.town))
  if (entries.length < 5 || all.length < 2) return null
  return { pets: entries.length, towns: all.length, rows: all.slice(0, n), more: Math.max(0, all.length - n), max: all[0].count }
}

const MULT = { 2: 'double', 3: 'triple' }

// A Double Vote Hour (bonus window) or a sponsor's Match Hour, on now or
// starting within a day and a half: the next of each. Sponsors buy these,
// so the card carries the sponsor's name. A match is the sponsor's money
// for the shelters, never votes.
export function sponsorHours({ windows = [], matches = [], now = Date.now() }) {
  const next = (list) =>
    list
      .filter((x) => Date.parse(x.ends_at) > now && Date.parse(x.starts_at) - now < 36 * 3600000)
      .sort((a, b) => Date.parse(a.starts_at) - Date.parse(b.starts_at))[0]
  const out = []
  const w = next(windows)
  if (w) {
    out.push({
      kind: 'bonus',
      id: w.id,
      live: Date.parse(w.starts_at) <= now,
      title: windowTitle(w),
      ...sprintParts(w),
      endsAt: w.ends_at,
      line: `Every vote pack counts ${MULT[w.multiplier] || `${w.multiplier} times over`}`,
      sponsor: w.sponsor_name || null,
    })
  }
  const m = next(matches)
  if (m) {
    const cap = m.cap_cents ? `, up to ${fmtMoney(m.cap_cents, { whole: true })}` : ''
    out.push({
      kind: 'match',
      id: m.id,
      live: Date.parse(m.starts_at) <= now,
      title: 'Match Hour',
      ...sprintParts(m),
      endsAt: m.ends_at,
      line: `${m.sponsor_name || 'A sponsor'} matches every vote pack for the shelters${cap}`,
      sponsor: m.sponsor_name || null,
    })
  }
  return out.map((h) => ({ ...h, until: glue(`Until ${apTime(h.endsAt)}`) }))
}

// The contest in four figures: pets, towns, votes, dollars for the shelters
// (sales' share plus sponsor matches, as the counter shows it). Null until
// there is a vote to count.
export function contestNumbers({ entries = [], stats = null, final = false }) {
  const votes = Number(stats?.votes || 0) + Number(stats?.free_votes || 0)
  if (!votes) return null
  const towns = new Set(entries.map((e) => String(e.town || '').trim().toLowerCase()).filter(Boolean)).size
  const cents = Number(stats?.shelter_cents || 0) + Number(stats?.match_cents || 0)
  const pets = Number(stats?.entries) || entries.length
  return {
    final,
    cents,
    figures: [
      { big: fmtN(pets), label: pets === 1 ? 'pet entered' : 'pets entered' },
      towns > 1 ? { big: fmtN(towns), label: 'towns' } : null,
      { big: fmtN(votes), label: votes === 1 ? 'vote cast' : 'votes cast' },
      cents > 0 ? { big: fmtMoney(cents, { whole: true }), label: 'for the shelters', money: true } : null,
    ].filter(Boolean),
  }
}

const fmtN = (n) => new Intl.NumberFormat('en-US').format(n || 0)
const fmtPair = (a, b) => `${fmtN(a)}–${fmtN(b)}`

export const lastDecidedRound = (rounds) => [...rounds].filter(done).sort(bySeq).pop() || null

// The last decided round and who came out of it. Round 1's winners are the
// seeded field; a bracket round's are its matchup winners. `totals` is that
// round's Map<entry_id, { votes }>.
export function roundResults({ rounds, matchups, entries, totals, bracketSize = 16 }) {
  const round = lastDecidedRound(rounds)
  if (!round) return null
  const last = finalSeq(bracketSize)
  const label = roundLabel(round.seq, bracketSize)
  const nextLabel = round.seq < last ? roundLabel(round.seq + 1, bracketSize) : null
  const byId = new Map(entries.map((e) => [e.id, e]))
  let winners
  if (round.seq === 1) {
    winners = entries
      .filter((e) => e.seed != null)
      .sort((a, b) => a.seed - b.seed)
      .map((e) => ({ entry: e, seed: e.seed, votes: totals.get(e.id)?.votes || 0, opponent: null }))
  } else {
    winners = matchups
      .filter((m) => m.round_id === round.id && m.winner_entry_id)
      .sort((a, b) => a.slot - b.slot)
      .map((m) => {
        const st = matchupStanding(m, totals, byId)
        const w = st.winner === st.a.id ? st.a : st.b
        const l = w === st.a ? st.b : st.a
        return { entry: w.entry, seed: w.seed, votes: w.votes, opponent: l.entry, opponentSeed: l.seed, opponentVotes: l.votes }
      })
      .filter((w) => w.entry)
  }
  return { round, label, nextLabel, final: round.seq === last, winners }
}

// "advances to the Elite Eight", and the score that got it there.
export function winnerLines(w, { label, nextLabel }) {
  const headline = nextLabel ? `advances to the ${nextLabel}` : 'is the champion'
  const detail = w.opponent
    ? `Beat ${w.opponent.pet_name}${w.opponentSeed != null ? ` (seed ${w.opponentSeed})` : ''}, ${fmtPair(w.votes, w.opponentVotes)}`
    : `Seed ${w.seed} · ${plural(w.votes, 'vote')} in the ${label}`
  return { headline, detail }
}

// Rounds a total down to a milestone worth announcing: $4,250 -> $4,000.
// Null below the first step, where the exact figure is the only honest one.
export function milestoneCents(cents) {
  const dollars = Math.floor((Number(cents) || 0) / 100)
  const step = dollars < 1000 ? 100 : dollars < 10000 ? 500 : dollars < 100000 ? 1000 : 5000
  const m = Math.floor(dollars / step) * step
  return m > 0 ? m * 100 : null
}

// ---------------------------------------------------------------- preview

// Made-up numbers on the real field, so staff can check every layout before
// there are results to post. Every image drawn from this carries a SAMPLE
// band. Deterministic: the same field always gets the same numbers.
export function sampleScenario(entries, { bracketSize = 16, now = Date.now() } = {}) {
  if (entries.length < 2) return null
  let size = 2
  while (size * 2 <= Math.min(bracketSize, entries.length)) size *= 2
  let s = 0x9e3779b9 ^ entries.length
  const rand = () => {
    s ^= s << 13
    s ^= s >>> 17
    s ^= s << 5
    return (s >>> 0) / 4294967296
  }
  const day = 86400000
  const r1 = { id: 'sample-r1', seq: 1, kind: 'open', status: 'open', opens_at: new Date(now - 4 * day).toISOString(), closes_at: new Date(now + 62 * 3600000).toISOString() }
  const totals1 = new Map(entries.map((e, i) => [e.id, { votes: Math.round(900 / (1 + i * 0.22) + rand() * 120) }]))
  const ranked = entries
    .map((entry) => ({ entry, votes: totals1.get(entry.id).votes }))
    .sort((a, b) => b.votes - a.votes || new Date(a.entry.created_at) - new Date(b.entry.created_at))
    .map((row, i) => ({ ...row, rank: i + 1 }))
  const seeded = ranked.slice(0, size).map((r, i) => ({ ...r.entry, seed: i + 1 }))
  const byId = new Map(seeded.map((e) => [e.id, e]))
  const r2 = { id: 'sample-r2', seq: 2, kind: 'bracket', status: 'open', opens_at: new Date(now - day).toISOString(), closes_at: new Date(now + 30 * 3600000).toISOString() }
  const order = bracketSeedOrder(size)
  const matchups = []
  for (let i = 0; i < order.length; i += 2) {
    matchups.push({ id: `sample-m${i / 2}`, round_id: r2.id, slot: i / 2, entry_a_id: seeded[order[i] - 1].id, entry_b_id: seeded[order[i + 1] - 1].id, winner_entry_id: null })
  }
  const totals2 = new Map(seeded.map((e) => [e.id, { votes: Math.round(80 + rand() * 260) }]))
  const decided = matchups.map((m) => {
    const st = matchupStanding(m, totals2, byId)
    return { ...m, winner_entry_id: st.leader === 'a' ? m.entry_a_id : m.entry_b_id }
  })
  const champ = seeded[0]
  const runnerUp = seeded[1] || seeded[0]
  return {
    bracketSize: size,
    openRound: r1,
    openTotals: totals1,
    ranked,
    seeded,
    byId,
    bracketRound: r2,
    matchups,
    bracketTotals: totals2,
    results: roundResults({ rounds: [{ ...r1, status: 'resolved' }, { ...r2, status: 'resolved' }], matchups: decided, entries: seeded, totals: totals2, bracketSize: size }),
    openResults: roundResults({ rounds: [{ ...r1, status: 'resolved' }], matchups: [], entries: seeded, totals: totals1, bracketSize: size }),
    champion: { entry: champ, seed: 1, votes: 1204, opponent: runnerUp, opponentSeed: runnerUp.seed, opponentVotes: 1150 },
    shelterCents: 425000,
  }
}

// The sample bracket a round in: the first round decided by its made-up
// totals, the next one open.
function sampleTree(sc, open) {
  const r2 = { ...sc.bracketRound, status: 'resolved' }
  const r3 = { ...open, id: 'sample-r3', seq: 3, status: 'open' }
  const first = sc.matchups.map((m) => {
    const st = matchupStanding(m, sc.bracketTotals, sc.byId)
    return { ...m, winner_entry_id: st.leader === 'a' ? m.entry_a_id : m.entry_b_id }
  })
  const next = []
  for (let i = 0; i < first.length; i += 2) {
    if (first[i + 1]) next.push({ id: `sample-n${i / 2}`, round_id: r3.id, slot: i / 2, entry_a_id: first[i].winner_entry_id, entry_b_id: first[i + 1].winner_entry_id, winner_entry_id: null })
  }
  return bracketTree({ bracketSize: sc.bracketSize, rounds: [r2, r3], matchups: [...first, ...next], byId: sc.byId })
}

// Every card type at once, on made-up numbers: the Social desk's "sample
// numbers" preview, and the newsroom kit's wall of cards
// (scripts/social-kit.mjs). `d`: { entries, shelters, at }.
export function sampleScene(contest, d, { fromCents = null } = {}) {
  const sc = sampleScenario(d.entries, { bracketSize: contest.bracket_size || 16, now: d.at })
  if (!sc) return null
  const day = 86400e3
  const cards = matchupCards(sc.matchups, sc.bracketRound, sc.bracketTotals, sc.byId)
  // One matchup with the worse seed in front, for the upset card.
  const fav = cards[0]
  const worse = fav.a.seed > fav.b.seed ? 'a' : 'b'
  const better = worse === 'a' ? 'b' : 'a'
  const upsetSt = { ...fav, [worse]: { ...fav[worse], votes: 226 }, [better]: { ...fav[better], votes: 212 }, leader: worse, tied: false, winner: null }
  // A sponsored hour on the coming evening (6 p.m. Central), six to 30 hours
  // out: always inside the day and a half the desk looks ahead.
  let eve = Math.ceil(d.at / day) * day
  if (eve - d.at < 6 * 3600e3) eve += day
  const hour = { starts_at: new Date(eve).toISOString(), ends_at: new Date(eve + 3600e3).toISOString() }
  // The round's last day: it closes this evening (8 p.m. Central), always
  // inside the next 24 hours, so the deadline card always has something to say.
  let close = Math.ceil(d.at / day) * day + 2 * 3600e3
  if (close - d.at > 24 * 3600e3) close -= day
  const lastDay = { ...sc.bracketRound, closes_at: new Date(close).toISOString() }
  return {
    contest,
    bracketSize: sc.bracketSize,
    phase: 'voting',
    now: d.at,
    shelters: d.shelters,
    stats: { shelter_cents: sc.shelterCents },
    // Every launch card at once, on made-up dates.
    launch: {
      stage: 'all',
      opensAt: new Date(d.at + 6 * day).toISOString(),
      closesAt: new Date(d.at + 30 * 3600e3).toISOString(),
      votingAt: new Date(d.at + 7 * day).toISOString(),
      entries: d.entries,
      fromCents,
      shelters: d.shelters,
    },
    openRound: sc.openRound,
    ranked: sc.ranked,
    bubble: bubbleRows(sc.ranked, sc.bracketSize),
    bracket: { round: lastDay, label: roundLabel(2, sc.bracketSize), cards },
    upsets: upsetCards([upsetSt]),
    closing: { facts: closingFacts({ round: lastDay, label: roundLabel(2, sc.bracketSize), now: d.at, cards }), round: lastDay },
    hours: sponsorHours({
      windows: [{ id: 'sample-w', ...hour, multiplier: 2, label: 'Double Vote Hour', sponsor_name: 'Example Pet Supply' }],
      matches: [{ id: 'sample-m', ...hour, ratio: 1, cap_cents: 50000, sponsor_name: 'Example Credit Union' }],
      now: d.at,
    }),
    numbers: contestNumbers({ entries: d.entries, stats: { entries: d.entries.length, votes: 12480, shelter_cents: sc.shelterCents }, final: false }),
    spotlight: spotlightPets(d.entries, { now: d.at, n: 1 }),
    tree: sampleTree(sc, lastDay),
    // Five pets from the middle of the field, each with a strong day.
    climbers: climberRows(d.entries, sc.openTotals, new Map(sc.ranked.slice(6, 14).map((r, i) => [r.entry.id, Math.round(r.votes * (0.2 + 0.07 * (i % 5)))])), sc.ranked),
    towns: townRows(d.entries),
    freeVote: { closesAt: lastDay.closes_at },
    stories: { round: lastDay, label: roundLabel(2, sc.bracketSize), cards: cards.slice(0, 1) },
    results: sc.results,
    champion: sc.champion,
    // Last Chance and the finale. (No sprints: no prizes.)
    lastChance: {
      rows: sc.ranked.slice(sc.bracketSize - 1, sc.bracketSize + 4).map((r, i) => ({ ...r, rank: i + 1 })),
      closesAt: new Date(d.at + 20 * 3600e3).toISOString(),
    },
    finale: {
      at: new Date(d.at + 2 * day).toISOString(),
      finalists: [
        { entry: sc.champion.entry, seed: sc.champion.seed },
        { entry: sc.champion.opponent, seed: sc.champion.opponentSeed },
      ],
    },
  }
}

// ---------------------------------------------------------------- keepsake

// The keepsake certificate every entrant can make once their pet's run is
// over (or at the finish): what the pet did, its votes over the whole
// contest, its club, and, at the finish, what voters raised. Only true
// things, and never "donation".
//   state: entryStates() row (champion | out | unseeded), or null when the
//          pet ran only in the Open Round of a contest with no bracket yet
//   total: the pet's votes over every round (useContestTotals)
//   raised: dollars raised for the shelters, as text, only at the finish
export function keepsakeCopy({ name, year, contestName, state, total = 0, club = null, raised = null, shelters = [], entries = 0, endedAt = null }) {
  const pet = String(name || 'This pet').trim()
  const contest = contestName || `Cutest Pet in ${NEWSROOM.region}`
  let feat
  if (state?.status === 'champion') feat = `is the ${year ? `${year} ` : ''}champion of ${contest}`
  else if (state?.status === 'out' && state.label) feat = `made the ${state.label} of ${contest}${year ? ` ${year}` : ''}`
  else feat = `ran in ${contest}${year ? ` ${year}` : ''}${entries > 1 ? `, one of ${plural(entries, 'pet')}` : ''}`
  const bits = [feat]
  if (total > 0) bits.push(`with ${plural(total, 'vote')} in all`)
  // A no-break space keeps "500 Club" on one line.
  const clubPart = club ? ` A member of the ${clubLabel(club).replace(/ (Club)$/, '\u00a0$1')}.` : ''
  const achievement = `${bits.join(', ')}.${clubPart}`
  const names = shelters.filter(Boolean)
  const who = names.length === 1 ? names[0] : 'local animal shelters'
  const raisedLine = raised ? `Together, voters raised ${raised} for ${who}.` : 'Every vote pack helped local animal shelters.'
  return {
    kicker: glue(`${contest}${year ? ` · ${year}` : ''}`),
    title: state?.status === 'champion' ? 'Certificate of Champion Cuteness' : 'Certificate of Cuteness',
    lead: 'This certifies that',
    name: pet,
    achievement: glue(achievement),
    raised: glue(raisedLine),
    date: endedAt ? glue(apDate(endedAt, { weekday: false, year: true })) : null,
  }
}

// ---------------------------------------------------------------- the launch

// Which launch cards the Social desk offers (D-14 to the Open Round): 'soon'
// before entries open (a draft with its dates, or submissions staged),
// 'open' while they are, 'closed' after, until voting starts. null otherwise.
export function launchStage(contest, phase) {
  if (!contest) return null
  if (contest.status === 'draft' || phase === 'coming') return contest.submissions_open_at ? 'soon' : null
  if (phase === 'submissions') return 'open'
  if (phase === 'submissions_closed') return 'closed'
  return null
}

// Calendar days from `now` to `at` on the newsroom's clock: 0 is today, 1
// tomorrow, whatever the hour.
const dayKey = (t) => new Intl.DateTimeFormat('en-CA', { timeZone: TIME_ZONE, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(t))
export function daysUntil(at, now = Date.now()) {
  return Math.round((Date.parse(dayKey(at)) - Date.parse(dayKey(now))) / 86400000)
}

// The countdown's words: "6 days" until entries open, then "tomorrow", "today".
export function countdownWords(at, now = Date.now()) {
  const d = daysUntil(at, now)
  if (d <= 0) return { big: 'Today', line: 'Entries open today', days: 0 }
  if (d === 1) return { big: 'Tomorrow', line: 'Entries open tomorrow', days: 1 }
  return { big: String(d), line: 'days until entries open', days: d }
}
