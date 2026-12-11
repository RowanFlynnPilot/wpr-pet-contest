import { useEffect, useMemo, useState } from 'react'
import { useBracket } from '../lib/data.js'
import { apCount, apWhen, capFirst, fmtInt, plural } from '../lib/format.js'
import { useReducedMotion } from '../lib/hooks.js'
import { isUpset, matchupStanding } from '../lib/rank.js'
import { countAt, revealRound, roundSummary, roundHeadlines } from '../lib/reveal.js'
import { roundLabel } from '../lib/rounds.js'
import Confetti from './Confetti.jsx'
import { useContest } from './ContestContext.jsx'
import { FaceOff } from './FaceOff.jsx'
import { Check } from './Icons.jsx'
import Modal from './Modal.jsx'
import PetPhoto from './PetPhoto.jsx'
import RaceChart from './RaceChart.jsx'
import { CrownMark, Lamp, Scoreboard } from './Scoreboard.jsx'

const COUNT_MS = 2200
const HOLD_MS = 7000

// A round's decided matchups that still have both pets, in slot order.
function useStandings(c, byId, round) {
  const { matchups, totalsByRound } = useBracket(c.rounds, { openRoundId: c.phase === 'voting' ? c.round?.id : null })
  return useMemo(() => {
    if (!round) return { standings: [], next: [] }
    const totals = totalsByRound.get(round.id) || new Map()
    const standings = matchups
      .filter((m) => m.round_id === round.id && m.winner_entry_id)
      .sort((x, y) => x.slot - y.slot)
      .map((m) => matchupStanding(m, totals, byId))
      .filter((s) => s.a.entry && s.b.entry)
    const nextRound = c.rounds.find((r) => r.kind === 'bracket' && r.seq === round.seq + 1)
    const next = nextRound
      ? matchups
          .filter((m) => m.round_id === nextRound.id)
          .sort((x, y) => x.slot - y.slot)
          .map((m) => ({ id: m.id, a: byId.get(m.entry_a_id), b: byId.get(m.entry_b_id) }))
          .filter((m) => m.a && m.b)
      : []
    return { standings, next, nextRound }
  }, [matchups, totalsByRound, byId, round, c.rounds])
}

// One matchup on the board: the counts climb from zero together, the pet
// with fewer stops, the winner runs on; then the result, then how it was won.
function Step({ st, round, label, nextLabel, c, reduced }) {
  const [p, setP] = useState(reduced ? 1 : 0)
  useEffect(() => {
    if (reduced) return undefined
    let raf
    const t0 = performance.now()
    const tick = (t) => {
      const q = Math.min(1, (t - t0) / COUNT_MS)
      // Ease out: quick at first, slowing into the final count.
      setP(1 - (1 - q) ** 3)
      if (q < 1) raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [reduced])
  const done = p >= 1
  const shown = countAt(st.a.votes, st.b.votes, p)
  const a = { ...st.a, votes: shown.a }
  const b = { ...st.b, votes: shown.b }
  const won = st.winner === st.a.id ? st.a : st.b
  const lost = won === st.a ? st.b : st.a
  const upset = isUpset(st)
  return (
    <Scoreboard
      label={label}
      clock={<span className="sb-clock final">{done ? 'Final' : 'Counting'}</span>}
      lamp={
        upset ? (
          <Lamp on={done} sr={done ? 'Upset: the lower seed won.' : ''}>
            Upset
          </Lamp>
        ) : null
      }
      className="reveal-board"
    >
      <FaceOff a={a} b={b} leading={done ? won === st.a : shown.a >= shown.b} quiet />
      <div className={`reveal-result${done ? ' in' : ''}`} aria-live="polite">
        {done && (
          <>
            <p className="reveal-winner">
              <Check size={18} /> {won.entry.pet_name} {nextLabel ? 'advances' : 'wins the crown'}
            </p>
            <p className="reveal-line">
              {fmtInt(won.votes)} to {fmtInt(lost.votes)} over {lost.entry.pet_name}
              {nextLabel ? `, and on to the ${nextLabel}.` : '.'}
            </p>
          </>
        )}
      </div>
      {done && <RaceChart round={round} a={st.a} b={st.b} now={c.now} />}
    </Scoreboard>
  )
}

function Summary({ c, label, standings, next, nextRound }) {
  const sum = roundSummary(standings)
  const nextLabel = nextRound ? roundLabel(nextRound.seq, c.bracketSize) : null
  // A replay of an older round: what came next has been played too.
  const past = nextRound?.status === 'resolved'
  const champion = !nextRound && standings.length === 1 ? (standings[0].winner === standings[0].a.id ? standings[0].a.entry : standings[0].b.entry) : null
  return (
    <div className={`reveal-summary${champion ? ' is-champion' : ''}`}>
      {champion ? (
        <>
          {/* The last step of the last reveal: the face, the crown landing
              on it, then the name. */}
          <Confetti />
          <div className="reveal-champ">
            <PetPhoto entry={champion} width={480} square alt="" />
            <CrownMark size={52} />
          </div>
          <p className="reveal-champ-kicker">{c.contest?.year} champion</p>
          <h3 className="reveal-champ-name">{champion.pet_name}</h3>
          <p className="reveal-sum">
            {champion.town ? `Of ${champion.town}. ` : ''}The {c.contest?.name || 'champion'}.
          </p>
          <a className="btn btn-primary" href="#/results">
            See the final bracket
          </a>
        </>
      ) : (
        <>
          <h3>{nextLabel && !past ? `The ${nextLabel} is set` : `The ${label} is final`}</h3>
          <p className="reveal-sum">
            {capFirst(apCount(sum.matchups, 'matchup'))}, {fmtInt(sum.votes)} votes{sum.upsets ? `, ${apCount(sum.upsets, 'upset')}` : ''}
            {sum.closest != null ? `. The closest was decided by ${plural(sum.closest, 'vote')}.` : '.'}
          </p>
          <ul className="reveal-next">
            {next.map((m) => (
              <li key={m.id}>
                <span className="reveal-pair">
                  <PetPhoto entry={m.a} width={80} square alt="" />
                  <PetPhoto entry={m.b} width={80} square alt="" />
                </span>
                <span>
                  <b>{m.a.pet_name}</b> vs. <b>{m.b.pet_name}</b>
                </span>
              </li>
            ))}
          </ul>
          {nextRound && !past && (
            <p className="small muted" style={{ margin: '0 0 12px' }}>
              {nextRound.status === 'open'
                ? `Voting is open and closes ${apWhen(nextRound.closes_at, c.now)}. Every total starts over at zero.`
                : 'Voting opens soon. Every total starts over at zero.'}
            </p>
          )}
          <a className="btn btn-primary" href="#/bracket">
            {nextRound?.status === 'open' ? `Vote in the ${nextLabel}` : 'See the bracket'}
          </a>
        </>
      )}
    </div>
  )
}

export function RevealModal({ round, byId, onClose }) {
  const c = useContest()
  const reduced = useReducedMotion()
  const { standings, next, nextRound } = useStandings(c, byId, round)
  const label = roundLabel(round.seq, c.bracketSize)
  const nextLabel = nextRound ? roundLabel(nextRound.seq, c.bracketSize) : null
  const steps = standings.length + 1
  const [i, setI] = useState(0)
  const [auto, setAuto] = useState(!reduced)
  const last = i >= steps - 1
  const go = (n) => setI((v) => Math.min(steps - 1, Math.max(0, v + n)))

  // Each matchup holds a while after its count, then the next comes up.
  useEffect(() => {
    if (!auto || last) return undefined
    const t = setTimeout(() => setI((v) => Math.min(steps - 1, v + 1)), COUNT_MS + HOLD_MS)
    return () => clearTimeout(t)
  }, [auto, last, i, steps])

  useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'ArrowRight') setI((v) => Math.min(steps - 1, v + 1))
      if (e.key === 'ArrowLeft') setI((v) => Math.max(0, v - 1))
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [steps])

  const st = standings[i]
  return (
    <Modal
      label={`The ${label} results`}
      onClose={onClose}
      className="race-modal reveal-modal"
      head={
        <div className="modal-head">
          <div>
            <h2>The {label} results</h2>
            <div className="sub">{last ? 'How the round finished' : `Matchup ${i + 1} of ${standings.length}`}</div>
          </div>
        </div>
      }
    >
      {st ? (
        <Step key={i} st={st} round={round} label={label} nextLabel={nextLabel} c={c} reduced={reduced} />
      ) : (
        <Summary c={c} label={label} standings={standings} next={next} nextRound={nextRound} />
      )}
      <div className="reveal-nav">
        <button type="button" className="btn btn-ghost btn-sm" onClick={() => go(-1)} disabled={i === 0}>
          Back
        </button>
        <span className="reveal-dots" aria-hidden="true">
          {Array.from({ length: steps }, (_, n) => (
            <i key={n} className={n === i ? 'on' : n < i ? 'done' : ''} />
          ))}
        </span>
        {last ? (
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => setI(0)}>
            Replay
          </button>
        ) : (
          <button type="button" className="btn btn-primary btn-sm" onClick={() => go(1)}>
            Next
          </button>
        )}
      </div>
      {!last && !reduced && (
        <p className="reveal-auto">
          <button type="button" className="reveal-link" onClick={() => setAuto((v) => !v)} aria-pressed={!auto}>
            {auto ? 'Pause' : 'Play on its own'}
          </button>
          <button type="button" className="reveal-link" onClick={() => setI(steps - 1)}>
            Skip to the end
          </button>
        </p>
      )}
    </Modal>
  )
}

// On Home and the bracket for two days after a bracket round finishes: the
// round in a line, and the way into the reveal.
export function ResultsCard({ byId }) {
  const c = useContest()
  const round = revealRound(c.rounds, c.now)
  const { standings } = useStandings(c, byId, round)
  const [open, setOpen] = useState(false)
  if (!round || !standings.length) return null
  const label = roundLabel(round.seq, c.bracketSize)
  const sum = roundSummary(standings)
  const heads = roundHeadlines(standings)
  // A round of one matchup (the Championship) is its score, not a tally.
  const s0 = standings[0]
  const only = standings.length === 1 ? (s0.winner === s0.a.id ? { won: s0.a, lost: s0.b } : { won: s0.b, lost: s0.a }) : null
  return (
    <section className="results-card" aria-label={`The ${label} results`}>
      <div className="results-faces" aria-hidden="true">
        {standings.slice(0, 8).map((s) => (
          <PetPhoto key={s.winner} entry={s.winner === s.a.id ? s.a.entry : s.b.entry} width={80} square alt="" />
        ))}
      </div>
      <div className="results-text">
        <h2>The {label} is final</h2>
        <p>
          {only
            ? `${only.won.entry.pet_name} beat ${only.lost.entry.pet_name}, ${fmtInt(only.won.votes)} to ${fmtInt(only.lost.votes)}.`
            : `${capFirst(apCount(sum.matchups, 'matchup'))}${sum.upsets ? `, ${apCount(sum.upsets, 'upset')}` : ''}${sum.closest != null ? `, the closest decided by ${plural(sum.closest, 'vote')}` : ''}.`}
        </p>
      </div>
      <button type="button" className="btn btn-sun" onClick={() => setOpen(true)}>
        Watch the results
      </button>
      {heads.length > 0 && (
        <ul className="results-tiles">
          {heads.map((h) => {
            const face = h.kind === 'most' ? h.top : h.won
            return (
              <li key={h.kind} className={`results-tile ${h.kind}`}>
                <PetPhoto entry={face.entry} width={96} square alt="" />
                <span className="results-tile-text">
                  <span className="results-tile-label">{h.kind === 'closest' ? 'Closest finish' : h.kind === 'upset' ? 'Biggest upset' : 'Most votes'}</span>
                  <a href={`#/pet/${face.entry.id}`}>{face.entry.pet_name}</a>
                  <span className="results-tile-line">
                    {h.kind === 'closest' && `beat ${h.lost.entry.pet_name} by ${plural(h.margin, 'vote')}`}
                    {h.kind === 'upset' && `No. ${h.won.seed} over No. ${h.lost.seed} ${h.lost.entry.pet_name}`}
                    {h.kind === 'most' && `${fmtInt(face.votes)} votes`}
                  </span>
                </span>
              </li>
            )
          })}
        </ul>
      )}
      {open && <RevealModal round={round} byId={byId} onClose={() => setOpen(false)} />}
    </section>
  )
}

// A finished round's column on the bracket: play its results back.
export function ReplayButton({ round, byId }) {
  const [open, setOpen] = useState(false)
  return (
    <>
      <button type="button" className="reveal-link replay" onClick={() => setOpen(true)}>
        Replay
      </button>
      {open && <RevealModal round={round} byId={byId} onClose={() => setOpen(false)} />}
    </>
  )
}
