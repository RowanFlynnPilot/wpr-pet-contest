import { lazy, Suspense, useMemo, useState } from 'react'
import { useRoundHourly } from '../lib/data.js'
import { PUBLIC_URL, printedUrl } from '../lib/env.js'
import { NEWSROOM } from '../config.js'
import { apWhen, plural, TIME_ZONE } from '../lib/format.js'
import { raceShareCopy } from '../lib/graphics/raceCopy.js'
import { displayUrl } from '../lib/graphics/layout.js'
import { dayStarts, raceSeries } from '../lib/race.js'
import { finalSeq, roundLabel } from '../lib/rounds.js'
import { Camera } from './Icons.jsx'
import { useContest } from './ContestContext.jsx'
import { FaceOff, UpsetLamp } from './FaceOff.jsx'
import Modal from './Modal.jsx'
import RaceChart from './RaceChart.jsx'
import { GameClock, Scoreboard } from './Scoreboard.jsx'

// The image maker (canvas drawing) loads only when someone asks for it.
const loadShare = () => import('./RaceSharePanel.jsx')
const RaceSharePanel = lazy(loadShare)

// One matchup, opened from its card: the board, the race hour by hour and
// the figures under it. `st` is matchupStanding(); `live` adds the way to vote.
export default function RaceModal({ st, round, live, onClose }) {
  const c = useContest()
  const label = roundLabel(round.seq, c.bracketSize)
  const nameA = st.a.entry.pet_name
  const nameB = st.b.entry.pet_name
  const decided = Boolean(st.winner)
  // The same race the chart draws, for the share image.
  const hourly = useRoundHourly(round)
  const from = new Date(round.opens_at).getTime()
  const to = new Date(round.closes_at).getTime()
  const minute = Math.floor(c.now / 60000) * 60000
  const aId = st.a.id
  const bId = st.b.id
  const aVotes = st.a.votes
  const bVotes = st.b.votes
  const open = round.status === 'open'
  const race = useMemo(
    () => raceSeries(hourly, aId, bId, { from, to, now: open ? minute : to, aVotes, bVotes }),
    [hourly, aId, bId, aVotes, bVotes, from, to, open, minute],
  )
  const days = useMemo(() => dayStarts(from, to, TIME_ZONE), [from, to])
  const [sharing, setSharing] = useState(false)
  const copy = raceShareCopy({ st, race, label, closesAt: round.closes_at, now: minute, decided, final: round.seq === finalSeq(c.bracketSize) })
  const pet = (p) => ({ entry: { id: p.entry.id, pet_name: p.entry.pet_name, photo_path: p.entry.photo_path }, votes: p.votes })
  const shareData = { a: pet(st.a), b: pet(st.b), leader: st.tied ? null : st.leader, copy, race, from, to, days, where: displayUrl(printedUrl(NEWSROOM)) }
  const message = `${copy.headline}: ${nameA} vs. ${nameB} in the ${label} of ${c.contest?.name || 'the pet contest'}. ${decided ? 'See the bracket' : 'Vote'}: ${PUBLIC_URL}`
  return (
    <Modal
      label={`${nameA} versus ${nameB}: the race`}
      onClose={onClose}
      className="race-modal"
      head={
        <div className="modal-head">
          <div>
            <h2>{decided ? 'How it was won' : 'The race so far'}</h2>
            <div className="sub">
              {nameA} vs. {nameB} · {label}
            </div>
          </div>
        </div>
      }
    >
      <Scoreboard
        label={label}
        sub={live ? `Closes ${apWhen(round.closes_at, c.now)}` : null}
        clock={decided ? <span className="sb-clock final">Final</span> : <GameClock to={round.closes_at} done="Final count" />}
        lamp={<UpsetLamp standing={st} a={st.a} b={st.b} decided={decided} />}
      >
        <FaceOff a={st.a} b={st.b} leading={st.leader === 'a'} />
        <RaceChart round={round} a={st.a} b={st.b} now={c.now} detail />
      </Scoreboard>
      {live && !decided && (
        <p className="race-need">
          {st.tied
            ? `Level on votes. ${(st.leader === 'a' ? st.a : st.b).entry.pet_name} is through on the tiebreak as the better seed; one vote changes it.`
            : `${(st.leader === 'a' ? st.b : st.a).entry.pet_name} needs ${plural(st.toTake, 'vote')} to take the lead.`}
        </p>
      )}
      {live && (
        <div className="race-modal-vote">
          <a className="btn btn-primary" href={`#/pet/${st.a.entry.id}`}>
            <span className="btn-clip">Vote {nameA}</span>
          </a>
          <a className="btn btn-primary" href={`#/pet/${st.b.entry.id}`}>
            <span className="btn-clip">Vote {nameB}</span>
          </a>
        </div>
      )}
      {race && (
        <button
          type="button"
          className={`share-btn race-share-btn${sharing ? ' primary' : ''}`}
          onPointerEnter={loadShare}
          onFocus={loadShare}
          onClick={() => setSharing((o) => !o)}
          aria-expanded={sharing}
        >
          <Camera size={18} /> Share this race
        </button>
      )}
      {sharing && race && (
        <Suspense fallback={<span role="status" className="sr-only">Opening the image maker…</span>}>
          <RaceSharePanel data={shareData} message={message} />
        </Suspense>
      )}
      <p className="small muted" style={{ margin: '12px 0 0' }}>
        Counts by the hour. Totals reset every round.
      </p>
    </Modal>
  )
}
