import { useMemo } from 'react'
import { useBracket, useRoundHourly } from '../lib/data.js'
import { apTime, fmtInt } from '../lib/format.js'
import { matchupStanding } from '../lib/rank.js'
import { roundPulse } from '../lib/race.js'
import { useRollingNumber } from '../lib/hooks.js'
import { useContest } from './ContestContext.jsx'

// A live bracket round at a glance, over its matchups: the votes so far,
// the votes lately, the closest race and how often leads have changed.
// Counts only. Leaves itself out until the round has votes.
export default function RoundPulse({ round, byId }) {
  const c = useContest()
  const { matchups, totalsByRound } = useBracket(c.rounds, { openRoundId: c.phase === 'voting' ? c.round?.id : null })
  const hourly = useRoundHourly(round)
  const minute = Math.floor(c.now / 60000) * 60000
  const pulse = useMemo(() => {
    const totals = totalsByRound.get(round.id) || new Map()
    const standings = matchups
      .filter((m) => m.round_id === round.id)
      .map((m) => matchupStanding(m, totals, byId))
      .filter((s) => s.a.entry && s.b.entry)
    return roundPulse(hourly, standings, { from: new Date(round.opens_at).getTime(), to: new Date(round.closes_at).getTime(), now: minute })
  }, [matchups, totalsByRound, byId, hourly, round, minute])
  // The figures roll in when the strip appears, and to each new count after.
  const votes = useRollingNumber(pulse.votes, { from: 0 })
  const recent = useRollingNumber(pulse.recent, { from: 0 })
  const changes = useRollingNumber(pulse.changes, { from: 0 })
  if (!pulse.votes) return null
  const cl = pulse.closest
  return (
    <dl className="pulse" aria-label="The round so far">
      <div>
        <dt>Votes this round</dt>
        <dd className="n">{fmtInt(votes)}</dd>
      </div>
      <div>
        <dt>Since {apTime(new Date(pulse.since))}</dt>
        <dd className="n">
          {pulse.recent > 0 ? '+' : ''}
          {fmtInt(recent)}
        </dd>
      </div>
      <div>
        <dt>Lead changes</dt>
        <dd className="n">{fmtInt(changes)}</dd>
      </div>
      {cl && (
        <div className="wide">
          <dt>Closest race</dt>
          <dd>
            {cl.st.a.entry.pet_name} vs. {cl.st.b.entry.pet_name}
            <small>{cl.gap === 0 ? 'Level' : `${fmtInt(cl.gap)} ${cl.gap === 1 ? 'vote' : 'votes'} apart`}</small>
          </dd>
        </div>
      )}
    </dl>
  )
}
