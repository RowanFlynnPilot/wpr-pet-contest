// The champion's way through the bracket, one stop per round, for the
// results screen. Pure: the decided matchups and their published counts in,
// a short list out. Counts come from resolved rounds, so they never move.
import { roundLabel } from './rounds.js'

// stops: [{ seq, label, opponent, seed, votes, against, margin, upset, walkover }]
// in round order; `opponent` is the entry, or null when it is no longer
// public (disqualified or withdrawn), which is also when the count is not a
// contest: the pet advanced whatever the numbers.
export function championRoad({ champId, rounds = [], matchups = [], totalsByRound = new Map(), byId = new Map(), bracketSize = 16 }) {
  if (!champId) return []
  const champSeed = byId.get(champId)?.seed ?? null
  return rounds
    .filter((r) => r.kind === 'bracket' && r.status === 'resolved')
    .sort((a, b) => a.seq - b.seq)
    .map((r) => {
      const m = matchups.find((x) => x.round_id === r.id && x.winner_entry_id === champId && (x.entry_a_id === champId || x.entry_b_id === champId))
      if (!m) return null
      const otherId = m.entry_a_id === champId ? m.entry_b_id : m.entry_a_id
      const opponent = (otherId && byId.get(otherId)) || null
      const totals = totalsByRound.get(r.id) || new Map()
      const votes = totals.get(champId)?.votes || 0
      const against = otherId ? totals.get(otherId)?.votes || 0 : 0
      const seed = opponent?.seed ?? null
      const walkover = !opponent
      return {
        seq: r.seq,
        label: roundLabel(r.seq, bracketSize),
        opponent,
        seed,
        votes,
        against,
        margin: walkover ? null : votes - against,
        // The champion was the worse seed and still won on the count.
        upset: !walkover && champSeed != null && seed != null && champSeed > seed,
        walkover,
      }
    })
    .filter(Boolean)
}

// The contest in the champion's numbers: votes over the whole bracket, the
// closest call and how many better seeds it beat.
export function roadSummary(stops) {
  const played = stops.filter((s) => !s.walkover)
  const closest = played.length ? played.reduce((a, b) => (b.margin < a.margin ? b : a)) : null
  return {
    wins: stops.length,
    votes: stops.reduce((n, s) => n + s.votes, 0),
    upsets: played.filter((s) => s.upset).length,
    closest,
  }
}
