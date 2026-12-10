// A bracket round's first day: Home says so, loudly, then stops on its own.

export const KICKOFF_MS = 24 * 3600e3

// c: the contest context. The round that just opened, for a day, else null.
export function kickoffRound(c) {
  const r = c?.round
  if (c?.phase !== 'voting' || r?.kind !== 'bracket' || !r.opens_at) return null
  const age = c.now - new Date(r.opens_at).getTime()
  return age >= 0 && age <= KICKOFF_MS ? r : null
}
