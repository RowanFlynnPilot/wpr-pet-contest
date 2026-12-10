import { apWhen, plural } from '../lib/format.js'
import { roundLabel } from '../lib/rounds.js'
import { useContest } from './ContestContext.jsx'
import { FaceOff, UpsetLamp } from './FaceOff.jsx'
import Modal from './Modal.jsx'
import RaceChart from './RaceChart.jsx'
import { GameClock, Scoreboard } from './Scoreboard.jsx'

// One matchup, opened from its card: the board, the race hour by hour and
// the figures under it. `st` is matchupStanding(); `live` adds the way to vote.
export default function RaceModal({ st, round, live, onClose }) {
  const c = useContest()
  const label = roundLabel(round.seq, c.bracketSize)
  const nameA = st.a.entry.pet_name
  const nameB = st.b.entry.pet_name
  const decided = Boolean(st.winner)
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
      <p className="small muted" style={{ margin: '12px 0 0' }}>
        Counts by the hour. Totals reset every round.
      </p>
    </Modal>
  )
}
