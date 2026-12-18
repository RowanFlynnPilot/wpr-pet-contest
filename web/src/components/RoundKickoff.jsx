import { useState } from 'react'
import { useBracket } from '../lib/data.js'
import { apCount, apWhen, capFirst, period } from '../lib/format.js'
import { kickoffRound } from '../lib/kickoff.js'
import { roundLabel } from '../lib/rounds.js'
import { useContest } from './ContestContext.jsx'
import Confetti from './Confetti.jsx'
import { Arrow } from './Icons.jsx'
import PetPhoto from './PetPhoto.jsx'

// Paper falls the first time a reader sees a round's kickoff, not on every visit.
export function firstSight(roundId) {
  try {
    const key = `kickoff:${roundId}`
    if (localStorage.getItem(key)) return false
    localStorage.setItem(key, '1')
    return true
  } catch {
    return false
  }
}

// A bracket round's first day (lib/kickoff.js): the pets still in it, paired
// off, on a band at the top of Home. It names no count; every one is zero.
export default function RoundKickoff({ byId }) {
  const c = useContest()
  const round = kickoffRound(c)
  const { matchups } = useBracket(round ? c.rounds : [], { openRoundId: round?.id || null })
  const [fresh] = useState(() => (round ? firstSight(round.id) : false))
  if (!round) return null
  const pairs = matchups
    .filter((m) => m.round_id === round.id)
    .sort((a, b) => a.slot - b.slot)
    .map((m) => ({ id: m.id, a: byId.get(m.entry_a_id), b: byId.get(m.entry_b_id) }))
    .filter((p) => p.a && p.b)
  if (!pairs.length) return null
  const label = roundLabel(round.seq, c.bracketSize)
  const one = pairs.length === 1
  // Four pets or fewer: the faces get the room the pairs no longer need.
  const big = pairs.length <= 2
  return (
    <section className="kickoff" aria-label={`The ${label} has begun`}>
      {fresh && <Confetti count={40} />}
      <div className="kickoff-text">
        <p className="kickoff-kicker">
          <span className="live-dot" aria-hidden="true" /> The {label} · just opened
        </p>
        <h2>
          {capFirst(apCount(pairs.length * 2, 'pet'))} left. {one ? 'One matchup for the crown.' : `${capFirst(apCount(pairs.length, 'matchup'))}.`}
        </h2>
        <p className="kickoff-sub">
          Every count is back to zero. {period(`Voting closes ${apWhen(round.closes_at, c.now, { long: true })}`)}
        </p>
        <a className="btn kickoff-go" href="#/bracket">
          Vote in the {label} <Arrow size={15} />
        </a>
      </div>
      <ol className={`kickoff-pairs${big ? ' big' : ''}`}>
        {pairs.map((p, i) => (
          <li key={p.id} style={{ '--i': i }}>
            <a href={`#/bracket?m=${p.id}`} aria-label={`${p.a.pet_name} versus ${p.b.pet_name}`}>
              <span className="kickoff-faces" aria-hidden="true">
                <span className="kickoff-face a">
                  <PetPhoto entry={p.a} width={big ? 320 : 160} square alt="" />
                </span>
                <span className="kickoff-vs">vs</span>
                <span className="kickoff-face b">
                  <PetPhoto entry={p.b} width={big ? 320 : 160} square alt="" />
                </span>
              </span>
              <span className="kickoff-names" aria-hidden="true">
                <span>{p.a.pet_name}</span>
                <span>{p.b.pet_name}</span>
              </span>
            </a>
          </li>
        ))}
      </ol>
    </section>
  )
}
