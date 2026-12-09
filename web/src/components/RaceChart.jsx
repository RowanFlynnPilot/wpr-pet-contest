import { useId, useMemo, useState } from 'react'
import { useRoundHourly } from '../lib/data.js'
import { TIME_ZONE, apNumber, apTime, fmtInt } from '../lib/format.js'
import { dayStarts, monotonePath, raceSeries, recentSince, recentVotes } from '../lib/race.js'
import PetPhoto from './PetPhoto.jsx'

const W = 600
const H = 150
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
  const uid = useId().replace(/[^a-zA-Z0-9]/g, '')
  if (!race) return null

  const { points, max, changes } = race
  const x = (t) => ((t - from) / (to - from)) * 100
  const y = (v) => 100 - (v / (max * 1.08)) * 100
  // Smooth, and never dipping: a count cannot fall between two hours.
  const px = (t) => (x(t) / 100) * W
  const py = (v) => (y(v) / 100) * H
  const line = (k) => monotonePath(points.map((p) => ({ x: px(p.t), y: py(p[k]) })))
  const dA = line('a')
  const dB = line('b')
  const x0 = px(points[0].t).toFixed(1)
  const x1 = px(points[points.length - 1].t).toFixed(1)
  // The ground under a line, and the sky over it: where one pet's ground
  // meets the other's sky is the stretch it led, and that is what is tinted.
  const under = (d) => `${d}L${x1} ${H}L${x0} ${H}Z`
  const over = (d) => `${d}L${x1} 0L${x0} 0Z`
  const last = points[points.length - 1]
  const nameA = a.entry?.pet_name || 'Removed'
  const nameB = b.entry?.pet_name || 'Removed'
  const ahead = last.a === last.b ? null : last.a > last.b ? nameA : nameB
  const done = round.status !== 'open' || now >= to

  const ledAll = race.led.a + race.led.b
  const ledA = ledAll ? Math.round((race.led.a / ledAll) * 100) : 50
  const lately = recentSince(minute)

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

  // A face rides the end of each line. Two that would overlap are eased
  // apart, the pet in front staying on top.
  const GAP = 24
  let ta = y(last.a)
  let tb = y(last.b)
  if (Math.abs(ta - tb) < GAP) {
    const mid = Math.min(Math.max((ta + tb) / 2, GAP / 2 + 4), 96 - GAP / 2)
    const aUp = last.a >= last.b
    ta = mid + (aUp ? -GAP / 2 : GAP / 2)
    tb = mid + (aUp ? GAP / 2 : -GAP / 2)
  }
  const faces = [
    { k: 'b', entry: b.entry, top: tb, front: last.b > last.a },
    { k: 'a', entry: a.entry, top: ta, front: last.a > last.b },
  ]

  return (
    <figure className="race">
      <figcaption className="race-cap">
        <span className="race-title">{done ? 'How it was won' : 'The race so far'}</span>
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
        <span className={`race-finish${done ? ' done' : ''}`} aria-hidden="true" />
        <svg className="race-lines" viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" aria-hidden="true">
          <defs>
            <clipPath id={`${uid}ua`}>
              <path d={under(dA)} />
            </clipPath>
            <clipPath id={`${uid}ub`}>
              <path d={under(dB)} />
            </clipPath>
            <clipPath id={`${uid}oa`}>
              <path d={over(dA)} />
            </clipPath>
            <clipPath id={`${uid}ob`}>
              <path d={over(dB)} />
            </clipPath>
          </defs>
          <g clipPath={`url(#${uid}ua)`}>
            <rect className="lead a" width={W} height={H} clipPath={`url(#${uid}ob)`} />
          </g>
          <g clipPath={`url(#${uid}ub)`}>
            <rect className="lead b" width={W} height={H} clipPath={`url(#${uid}oa)`} />
          </g>
          <path className={`b${last.b > last.a ? ' front' : ''}`} d={dB} />
          <path className={`a${last.a > last.b ? ' front' : ''}`} d={dA} />
        </svg>
        {race.flips.map((f) => (
          <span className={`race-flip ${f.side}`} style={{ left: `${x(f.t)}%` }} key={f.t} aria-hidden="true" />
        ))}
        {!hover &&
          faces.map((f) => (
            <span className={`race-face ${f.k}${f.front ? ' front' : ''}${f.front && !done ? ' live' : ''}`} style={{ left: `${x(last.t)}%`, top: `${f.top}%` }} key={f.k} aria-hidden="true">
              <PetPhoto entry={f.entry} width={80} square eager alt="" />
            </span>
          ))}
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
          <div className="wide">
            <dt>Time in front</dt>
            <dd>
              <span className="race-led" role="img" aria-label={`${nameA} ${ledA}% of the round so far, ${nameB} ${100 - ledA}%`}>
                <i style={{ width: `${ledA}%` }} />
              </span>
              <span className="race-led-key">
                <span>
                  {nameA} {ledA}%
                </span>
                <span>
                  {nameB} {100 - ledA}%
                </span>
              </span>
            </dd>
          </div>
          {race.bigHour && (
            <div className={done ? 'wide' : 'half'}>
              <dt>Biggest hour</dt>
              <dd>
                {race.bigHour.side === 'a' ? nameA : nameB}, {fmtInt(race.bigHour.votes)}
                <small>
                  {dayLong.format(race.bigHour.t)}, {apTime(new Date(race.bigHour.t))}
                </small>
              </dd>
            </div>
          )}
          {!done && (
            <div className={race.bigHour ? 'half' : 'wide'}>
              <dt>Since {apTime(new Date(lately))}</dt>
              <dd>
                {nameA} {fmtInt(recentVotes(hourly, a.id, lately))}
                <small>
                  {nameB} {fmtInt(recentVotes(hourly, b.id, lately))}
                </small>
              </dd>
            </div>
          )}
        </dl>
      )}
    </figure>
  )
}
