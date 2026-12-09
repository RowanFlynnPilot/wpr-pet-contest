import { useMemo, useState } from 'react'
import { useRoundHourly } from '../lib/data.js'
import { TIME_ZONE, apNumber, apTime, fmtInt } from '../lib/format.js'
import { dayStarts, raceSeries } from '../lib/race.js'

const W = 600
const H = 120
const day = new Intl.DateTimeFormat('en-US', { timeZone: TIME_ZONE, weekday: 'short' })
const dayLong = new Intl.DateTimeFormat('en-US', { timeZone: TIME_ZONE, weekday: 'long' })

// The race so far in one matchup: each pet's count climbing hour by hour
// across the round, on the board under the two faces. `a` wears the same
// colour as the tug bar above it. Leaves itself out until there is a race.
// `detail` adds the figures under it: lead changes, the biggest lead, and
// how long the pet in front has been there.
export default function RaceChart({ round, a, b, now, detail = false }) {
  const hourly = useRoundHourly(round)
  const from = new Date(round.opens_at).getTime()
  const to = new Date(round.closes_at).getTime()
  // The clock only matters to the minute here.
  const minute = Math.floor(now / 60000) * 60000
  const race = useMemo(
    () => (a.id && b.id ? raceSeries(hourly, a.id, b.id, { from, to, now: round.status === 'open' ? minute : to, aVotes: a.votes, bVotes: b.votes }) : null),
    [hourly, a.id, b.id, a.votes, b.votes, from, to, round.status, minute],
  )
  const days = useMemo(() => dayStarts(from, to, TIME_ZONE), [from, to])
  const [at, setAt] = useState(null)
  if (!race) return null

  const { points, max, changes } = race
  const x = (t) => ((t - from) / (to - from)) * 100
  const y = (v) => 100 - (v / (max * 1.08)) * 100
  const path = (k) => points.map((p, i) => `${i ? 'L' : 'M'}${((x(p.t) / 100) * W).toFixed(1)} ${((y(p[k]) / 100) * H).toFixed(1)}`).join('')
  const last = points[points.length - 1]
  const nameA = a.entry?.pet_name || 'Removed'
  const nameB = b.entry?.pet_name || 'Removed'
  const ahead = last.a === last.b ? null : last.a > last.b ? nameA : nameB
  const done = round.status !== 'open' || now >= to

  let story
  if (changes === 0) story = ahead ? `${ahead} ${done ? 'led' : 'has led'} from the first vote.` : 'Level all the way.'
  else story = `The lead ${done ? 'changed' : 'has changed'} hands ${changes === 1 ? 'once' : changes === 2 ? 'twice' : `${apNumber(changes)} times`}.`

  const move = (e) => {
    const box = e.currentTarget.getBoundingClientRect()
    const t = from + ((e.clientX - box.left) / box.width) * (to - from)
    let best = 0
    for (let i = 1; i < points.length; i++) if (Math.abs(points[i].t - t) < Math.abs(points[best].t - t)) best = i
    setAt(best)
  }
  const hover = at != null ? points[Math.min(at, points.length - 1)] : null

  return (
    <figure className="race">
      <figcaption className="race-cap">
        <span className="race-title">The race so far</span>
        <span className="race-key">
          <i className="a" aria-hidden="true" />
          {nameA}
        </span>
        <span className="race-key">
          <i className="b" aria-hidden="true" />
          {nameB}
        </span>
      </figcaption>
      <div className="race-plot" onPointerMove={move} onPointerDown={move} onPointerLeave={() => setAt(null)}>
        {days.map((t) => (
          <span className="race-day" style={{ left: `${x(t)}%` }} key={t} aria-hidden="true">
            <b>{day.format(t)}</b>
          </span>
        ))}
        <svg className="race-lines" viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" aria-hidden="true">
          <path className="b" d={path('b')} />
          <path className="a" d={path('a')} />
        </svg>
        {!hover && (
          <>
            <span className="race-dot b" style={{ left: `${x(last.t)}%`, top: `${y(last.b)}%` }} aria-hidden="true" />
            <span className="race-dot a" style={{ left: `${x(last.t)}%`, top: `${y(last.a)}%` }} aria-hidden="true" />
          </>
        )}
        {hover && (
          <>
            <span className="race-rule" style={{ left: `${x(hover.t)}%` }} aria-hidden="true" />
            <span className="race-dot b" style={{ left: `${x(hover.t)}%`, top: `${y(hover.b)}%` }} aria-hidden="true" />
            <span className="race-dot a" style={{ left: `${x(hover.t)}%`, top: `${y(hover.a)}%` }} aria-hidden="true" />
            <span className={`race-tip${x(hover.t) > 55 ? ' left' : ''}`} style={{ left: `${x(hover.t)}%` }} aria-hidden="true">
              <span className="when">
                {dayLong.format(hover.t)}, {apTime(new Date(hover.t))}
              </span>
              <span>
                <i className="a" />
                {nameA} <b>{fmtInt(hover.a)}</b>
              </span>
              <span>
                <i className="b" />
                {nameB} <b>{fmtInt(hover.b)}</b>
              </span>
            </span>
          </>
        )}
      </div>
      <p className="race-story">{story}</p>
      {detail && (
        <dl className="race-stats">
          <div>
            <dt>Lead changes</dt>
            <dd>{fmtInt(changes)}</dd>
          </div>
          <div>
            <dt>Biggest lead</dt>
            <dd>{race.biggest.lead ? `${race.biggest.side === 'a' ? nameA : nameB} by ${fmtInt(race.biggest.lead)}` : 'None'}</dd>
          </div>
          <div>
            <dt>{done ? 'Ahead for good from' : 'In front since'}</dt>
            <dd>{ahead && race.since != null ? (changes === 0 ? 'The first vote' : `${dayLong.format(race.since)}, ${apTime(new Date(race.since))}`) : 'Level'}</dd>
          </div>
        </dl>
      )}
    </figure>
  )
}
