import { finalHour, finalMinutes } from '../lib/finalHour.js'
import { apTime, period } from '../lib/format.js'
import { roundLabel } from '../lib/rounds.js'
import { useContest } from './ContestContext.jsx'
import { InlineCountdown } from './Countdown.jsx'

// Site-wide strip for the last 60 minutes of a round: what is closing, when,
// the seconds running down, and the way to the vote buttons.
export default function FinalHourBar() {
  const c = useContest()
  const closesAt = finalHour(c)
  if (!closesAt) return null
  const last = Boolean(finalMinutes(c))
  const bracket = c.round.kind === 'bracket'
  const name = c.overtime ? 'Last Chance' : `The ${roundLabel(c.round.seq, c.bracketSize)}`
  return (
    <div className={`bonus-bar final-hour${last ? ' final-minutes' : ''}`} role="status">
      <div className="wrap">
        <span className="final-dot" aria-hidden="true" />
        <strong>{last ? 'Final minutes' : 'Final hour'}</strong>
        <span>
          <span className="bonus-explain">
            {period(`${name} closes at ${apTime(closesAt)}`)}{' '}
          </span>
          <InlineCountdown to={closesAt} /> left
        </span>
        <a href={bracket ? '#/bracket' : '#/gallery'}>{bracket ? 'See the matchups' : 'Vote now'}</a>
      </div>
    </div>
  )
}
