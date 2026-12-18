import { useState } from 'react'
import { useBracket } from '../lib/data.js'
import { apCount, apWhen, capFirst, fmtInt, period, plural } from '../lib/format.js'
import { kickoffRound } from '../lib/kickoff.js'
import { useLeadChange } from '../lib/leadChange.js'
import { matchupStanding } from '../lib/rank.js'
import { roundLabel } from '../lib/rounds.js'
import Confetti from './Confetti.jsx'
import { UpsetLamp } from './FaceOff.jsx'
import { firstSight } from './RoundKickoff.jsx'
import PetPhoto from './PetPhoto.jsx'
import RaceChart from './RaceChart.jsx'
import { CrownMark, Digits, GameClock } from './Scoreboard.jsx'
import VoteButton from './VoteButton.jsx'

// The live round when it is one matchup between two pets still in the
// contest (the Championship): its round and standing, else null. Home draws
// the poster below in place of its usual first screen.
export function useTitleBout(c, byId) {
  const round = c.phase === 'voting' && c.round?.kind === 'bracket' ? c.round : null
  const { matchups, totalsByRound } = useBracket(round ? c.rounds : [], { openRoundId: round?.id || null })
  if (!round) return null
  const live = matchups.filter((m) => m.round_id === round.id)
  if (live.length !== 1) return null
  const st = matchupStanding(live[0], totalsByRound.get(round.id) || new Map(), byId)
  return st.a.entry && st.b.entry && !st.winner ? { round, st } : null
}

function Corner({ side, lead, round }) {
  const e = side.entry
  return (
    <div className={`bout-corner${lead ? ' lead' : ''}`}>
      <a className="bout-photo" href={`#/pet/${e.id}`} tabIndex={-1} aria-hidden="true">
        <PetPhoto entry={e} width={640} square alt="" />
        {lead && <CrownMark size={46} />}
      </a>
      <a className="bout-name" href={`#/pet/${e.id}`}>
        {e.pet_name}
        {lead && <span className="sr-only"> (leading)</span>}
      </a>
      <span className="bout-meta">{[side.seed != null ? `No. ${side.seed}` : '', e.town].filter(Boolean).join(' · ')}</span>
      <Digits value={side.votes} label={`${e.pet_name}: ${plural(side.votes, 'vote')}`} dim={!lead} />
      <VoteButton entry={e} round={round} className="btn btn-lg bout-vote">
        <span>Vote for {e.pet_name}</span>
      </VoteButton>
    </div>
  )
}

// The Championship on Home: two pets, one crown, drawn as a poster. The
// same numbers as the scoreboard, at the size of the moment.
export default function TitleBout({ c, round, st }) {
  const { a, b } = st
  const total = a.votes + b.votes
  const leading = st.leader === 'a'
  const lead = leading ? a : b
  const trail = leading ? b : a
  const gap = lead.votes - trail.votes
  const pct = total ? Math.round((a.votes / total) * 100) : 50
  const flipped = useLeadChange(`${a.id}:${b.id}`, lead.id || null, total, true)
  const label = roundLabel(round.seq, c.bracketSize)
  // The round's first day (lib/kickoff.js): the band RoundKickoff puts over
  // Home for every other round, here as a strip on the poster, which already
  // has the faces. Paper falls once.
  const kick = kickoffRound(c)?.id === round.id
  const [fresh] = useState(() => (kick ? firstSight(round.id) : false))
  const field = Number(c.stats?.entries) || 0
  return (
    <section className="home-arena">
      <div className="wrap">
        {kick && (
          <div className="kickoff bout-kickoff">
            {fresh && <Confetti count={40} />}
            <p className="kickoff-kicker">
              <span className="live-dot" aria-hidden="true" /> The {label} · just opened
            </p>
            <p className="bout-kickoff-line">
              <b>{field > 2 ? `${capFirst(apCount(field, 'pet'))} entered. Two are left.` : 'Two pets left.'}</b> Every count is back to zero. {period(`Voting closes ${apWhen(round.closes_at, c.now, { long: true })}`)}
            </p>
          </div>
        )}
        <div className="scoreboard bout">
          <div className="sb-head">
            <span className="sb-round">
              The {label} · voting now
              <span className="sb-sub">Closes {apWhen(round.closes_at, c.now)}</span>
            </span>
            <UpsetLamp standing={st} a={a} b={b} />
            <GameClock to={round.closes_at} done="Final count" />
          </div>
          <h1 className="bout-title">
            One crown. <em>Two pets.</em>
          </h1>
          {flipped && (
            <p className="sb-flip" role="status">
              <b>Lead change</b> {lead.entry.pet_name} goes in front
            </p>
          )}
          <div className="bout-ring">
            <Corner side={a} lead={total > 0 && leading} round={round} />
            <span className="bout-vs" aria-hidden="true">
              vs.
            </span>
            <Corner side={b} lead={total > 0 && !leading} round={round} />
          </div>
          <div className="sb-tug" role="img" aria-label={`${a.entry.pet_name} has ${pct}% of the votes`}>
            <i style={{ width: `${pct}%` }} />
          </div>
          <p className="bout-line">
            {total === 0
              ? 'No votes yet. The first one takes the lead.'
              : gap === 0
                ? `${a.entry.pet_name} and ${b.entry.pet_name} are tied at ${fmtInt(a.votes)}.`
                : `${lead.entry.pet_name} leads ${trail.entry.pet_name} by ${plural(gap, 'vote')}.`}
          </p>
          <RaceChart round={round} a={a} b={b} now={c.now} />
          <p className="sb-note">
            The pet with more votes when voting closes {apWhen(round.closes_at, c.now, { long: true })} takes the crown. Both started this round at zero.{' '}
            <a href="#/bracket">How they got here</a>
          </p>
        </div>
      </div>
    </section>
  )
}
