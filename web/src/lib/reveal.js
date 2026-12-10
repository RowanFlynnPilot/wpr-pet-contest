// The results reveal: a finished bracket round, played back one matchup at a
// time. Everything here is already public the moment the round resolves;
// the reveal only orders it.

import { isUpset } from './rank.js'

export const REVEAL_WINDOW_MS = 48 * 3600e3

// The bracket round whose results are news: the latest one resolved, for two
// days after it was. null before any has finished, or once it is old.
export function revealRound(rounds, now) {
  const done = (rounds || []).filter((r) => r.kind === 'bracket' && r.status === 'resolved' && r.resolved_at)
  const last = done.sort((a, b) => b.seq - a.seq)[0]
  if (!last) return null
  const age = now - new Date(last.resolved_at).getTime()
  return age >= 0 && age <= REVEAL_WINDOW_MS ? last : null
}

// standings: matchupStanding() for each decided matchup with both pets still
// in it, in slot order. What the round came to: how many upsets, and the
// narrowest margin.
export function roundSummary(standings) {
  const margins = standings.map((s) => Math.abs(s.a.votes - s.b.votes))
  return {
    matchups: standings.length,
    upsets: standings.filter((s) => isUpset(s)).length,
    closest: margins.length ? Math.min(...margins) : null,
    votes: standings.reduce((n, s) => n + s.a.votes + s.b.votes, 0),
  }
}

// The round's three stories, for the recap tiles: the narrowest finish, the
// biggest upset (by how far apart the seeds were) and the pet with the most
// votes. Each names its matchup's winner and loser. Fewer than two matchups
// is a score, not a recap.
export function roundHeadlines(standings) {
  if (standings.length < 2) return []
  const sides = (s) => (s.winner === s.a.id ? { won: s.a, lost: s.b } : { won: s.b, lost: s.a })
  const out = []
  const closest = [...standings].sort((x, y) => Math.abs(x.a.votes - x.b.votes) - Math.abs(y.a.votes - y.b.votes))[0]
  out.push({ kind: 'closest', ...sides(closest), margin: Math.abs(closest.a.votes - closest.b.votes) })
  const upsets = standings.filter((s) => isUpset(s)).map(sides)
  if (upsets.length) out.push({ kind: 'upset', ...upsets.sort((x, y) => y.won.seed - y.lost.seed - (x.won.seed - x.lost.seed))[0] })
  const most = standings.map(sides).sort((x, y) => Math.max(y.won.votes, y.lost.votes) - Math.max(x.won.votes, x.lost.votes))[0]
  const top = most.won.votes >= most.lost.votes ? most.won : most.lost
  out.push({ kind: 'most', ...most, top })
  return out
}

// Both counts climbing at the same pace, so the pet with fewer stops first
// and the winner keeps going: where each stands `p` (0 to 1) of the way.
export function countAt(a, b, p) {
  const top = Math.max(a, b)
  const at = Math.round(top * Math.min(1, Math.max(0, p)))
  return { a: Math.min(a, at), b: Math.min(b, at) }
}
