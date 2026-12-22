// The champion's way through the bracket, one stop per round, for the
// results screen. Pure: the decided matchups and their published counts in,
// a short list out. Counts come from resolved rounds, so they never move.
import { finalSeq, roundLabel } from './rounds.js'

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

// The rest of the last four, for the results screen's honours: the
// runner-up first, then the two pets beaten in the semifinals, best seed
// first. A pet no longer public is left out. Counts are published ones.
// [{ entry, runnerUp, wins, votes, exit: { label, beatenBy, votes, against } }]
export function finalFour({ rounds = [], matchups = [], totalsByRound = new Map(), byId = new Map(), bracketSize = 16 }) {
  const played = rounds.filter((r) => r.kind === 'bracket' && r.status === 'resolved')
  const last = finalSeq(bracketSize)
  const final = played.find((r) => r.seq === last)
  if (!final) return []
  const semi = played.find((r) => r.seq === last - 1)
  const ids = new Set(played.map((r) => r.id))
  const beaten = (round) =>
    matchups
      .filter((m) => m.round_id === round.id && m.winner_entry_id && m.entry_a_id && m.entry_b_id)
      .map((m) => {
        const id = m.winner_entry_id === m.entry_a_id ? m.entry_b_id : m.entry_a_id
        const entry = byId.get(id)
        if (!entry) return null
        const totals = totalsByRound.get(round.id) || new Map()
        return {
          entry,
          runnerUp: round.id === final.id,
          wins: matchups.filter((x) => ids.has(x.round_id) && x.winner_entry_id === id).length,
          votes: played.reduce((n, r) => n + (totalsByRound.get(r.id)?.get(id)?.votes || 0), 0),
          exit: {
            label: roundLabel(round.seq, bracketSize),
            beatenBy: byId.get(m.winner_entry_id) || null,
            votes: totals.get(id)?.votes || 0,
            against: totals.get(m.winner_entry_id)?.votes || 0,
          },
        }
      })
      .filter(Boolean)
      .sort((a, b) => (a.entry.seed ?? 99) - (b.entry.seed ?? 99))
  return [...beaten(final), ...(semi ? beaten(semi) : [])]
}
