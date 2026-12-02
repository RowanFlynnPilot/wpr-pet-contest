// Who makes the bracket from the Open Round, in words. With Last Chance on
// (0032) the top bracketSize - 1 are in, and places bracketSize to
// bracketSize + 4 keep voting for the last seed. Every "top N" a reader sees
// during the Open Round comes from here, so a page never promises the 16th
// pet a place it has not won.

export const LAST_CHANCE_POOL = 5

// The places that qualify outright.
export const safeSize = (bracketSize = 16, lastChance = false) => (lastChance ? bracketSize - 1 : bracketSize)

export function ordinal(n) {
  const v = n % 100
  const s = v >= 11 && v <= 13 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] || 'th'
  return `${n}${s}`
}

// "16th through 20th"
export const poolPlaces = (bracketSize = 16) => `${ordinal(bracketSize)} through ${ordinal(bracketSize + LAST_CHANCE_POOL - 1)}`

// True for a place that would go to Last Chance if the round closed now.
export const inPoolRange = (rank, bracketSize = 16, lastChance = false) =>
  lastChance && rank >= bracketSize && rank < bracketSize + LAST_CHANCE_POOL

// No closing period: callers finish the sentence.
//   "The top 16 make the bracket"
//   "The top 15 make the bracket, and 16th through 20th go to Last Chance for the last spot"
export function qualifyLine(bracketSize = 16, lastChance = false, { lead = 'The top', when = '' } = {}) {
  const first = `${lead} ${safeSize(bracketSize, lastChance)}${when ? ` ${when}` : ''} make the bracket`
  return lastChance ? `${first}, and ${poolPlaces(bracketSize)} go to Last Chance for the last spot` : first
}

// The scoreboards' closing note while voting is open.
export function bracketNote(bracketSize = 16, lastChance = false) {
  return lastChance
    ? `${qualifyLine(bracketSize, true)}. In the bracket, every total starts over.`
    : `The top ${bracketSize} make the bracket, where every total starts over.`
}
