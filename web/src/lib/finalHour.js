// The final hour of a round: the last 60 minutes before voting closes. The
// site says so everywhere, and a matchup within a few votes is flagged, so
// a reader who arrives late knows where a vote still decides something.
// In Last Chance the round carries Last Chance's close (lib/phase.js).

export const FINAL_HOUR_MS = 3600e3
export const TOO_CLOSE = 10
export const FINAL_MINUTES_MS = 600e3

// c: the contest context. The closing time while the final hour runs, else null.
export function finalHour(c) {
  if (c?.phase !== 'voting' || !c.round?.closes_at) return null
  const left = new Date(c.round.closes_at).getTime() - c.now
  return left > 0 && left <= FINAL_HOUR_MS ? c.round.closes_at : null
}

// The last ten minutes of that hour: the strip turns red and a close matchup pulses.
export function finalMinutes(c) {
  const closesAt = finalHour(c)
  return closesAt && new Date(closesAt).getTime() - c.now <= FINAL_MINUTES_MS ? closesAt : null
}

// st: matchupStanding(). Both pets still in it, undecided, a few votes apart.
export function tooClose(st) {
  if (!st?.a?.entry || !st?.b?.entry || st.winner) return false
  return Math.abs(st.a.votes - st.b.votes) <= TOO_CLOSE
}
