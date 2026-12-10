// What a race's share image says (lib/graphics/race.js draws it). Counts
// and times only, as the race card shows them: never a voter.
import { apTime, fmtInt, period, plural, TIME_ZONE } from '../format.js'
import { timeLeft } from './layout.js'

const dayLong = new Intl.DateTimeFormat('en-US', { timeZone: TIME_ZONE, weekday: 'long' })

// st: matchupStanding(); race: raceSeries() or null; label: the round's name.
// decided: the matchup has a winner; final: it was the Championship.
export function raceShareCopy({ st, race, label, closesAt, now, decided = false, final = false }) {
  const name = (s) => s.entry?.pet_name || 'Removed'
  const lead = st.leader === 'a' ? st.a : st.b
  const trail = st.leader === 'a' ? st.b : st.a
  const changes = race?.changes || 0
  const kicker = decided ? `${label} · Final` : `${label} · ${timeLeft(closesAt, now)}`

  let headline
  let sub
  if (decided) {
    const won = st.winner === st.a.id ? st.a : st.b
    const lost = won === st.a ? st.b : st.a
    headline = final ? `${name(won)} wins the crown` : `${name(won)} advances`
    sub = `${fmtInt(won.votes)} to ${fmtInt(lost.votes)} over ${name(lost)}.`
    if (changes) sub += ` The lead changed hands ${times(changes)}.`
  } else if (st.tied) {
    headline = `Level at ${fmtInt(lead.votes)}`
    sub = `${name(st.a)} and ${name(st.b)} are tied. One vote changes it.`
  } else if (changes && race?.since) {
    headline = `${name(lead)} took the lead`
    sub = `${period(`${dayLong.format(race.since)} at ${apTime(new Date(race.since))}`)} ${name(trail)} needs ${plural(st.toTake, 'vote')} to take it back.`
  } else {
    headline = `${name(lead)} leads by ${fmtInt(lead.votes - trail.votes)}`
    sub = `In front from the first vote. ${name(trail)} needs ${plural(st.toTake, 'vote')} to take the lead.`
  }

  const stats = []
  if (race) {
    stats.push({ label: 'Lead changes', value: fmtInt(changes) })
    if (race.biggest.side) stats.push({ label: 'Biggest lead', value: `${name(st[race.biggest.side])} by ${fmtInt(race.biggest.lead)}` })
    const all = race.led.a + race.led.b
    if (all) {
      const side = race.led.a >= race.led.b ? 'a' : 'b'
      stats.push({ label: 'Time in front', value: `${name(st[side])} ${Math.round((race.led[side] / all) * 100)}%` })
    }
  }
  return { kicker, headline, sub, stats, cta: decided ? 'See the bracket at' : 'Vote at' }
}

const times = (n) => (n === 1 ? 'once' : n === 2 ? 'twice' : `${fmtInt(n)} times`)
