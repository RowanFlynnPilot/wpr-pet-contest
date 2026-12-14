import { Fragment } from 'react'

import { useBracket, useRoundTotals } from '../lib/data.js'
import { apWhen, fmtInt, plural } from '../lib/format.js'
import { roundLabel } from '../lib/rounds.js'
import { useContest } from './ContestContext.jsx'
import Modal from './Modal.jsx'
import { PROFILE } from './PetAbout.jsx'
import PetPhoto from './PetPhoto.jsx'

// How a pet got through a round: the matchup it won there, as "Beat Fleetwood,
// 274 to 88". Null when it did not play that round, or the pet it beat has
// since left the contest.
export function wonLine(id, round, matchups, totalsByRound, byId) {
  if (!round) return null
  const m = matchups.find((x) => x.round_id === round.id && x.winner_entry_id === id)
  if (!m) return null
  const other = byId.get(m.entry_a_id === id ? m.entry_b_id : m.entry_a_id)
  if (!other) return null
  const totals = totalsByRound.get(round.id) || new Map()
  const mine = totals.get(id)?.votes || 0
  const theirs = totals.get(other.id)?.votes || 0
  return `Beat ${other.pet_name}, ${fmtInt(mine)} to ${fmtInt(theirs)}`
}

// An answer stands alone in its cell, so it starts with a capital, as a chip does.
const cap = (text) => String(text || '').replace(/^\p{Ll}/u, (ch) => ch.toUpperCase())

// The rows of the tape: a label and each pet's answer. The owners' answers
// show only where both pets gave one: a dash beside three lines about the
// other pet reads as the lesser pet, and the tape sets like beside like. The
// contest's own rows (seed, town, how it got here) keep a dash for a side
// with nothing, said aloud as "not given".
export function tapeRows({ a, b, openVotes, lastA, lastB, lastLabel }) {
  const rows = [
    { label: 'Seed', a: a.seed != null ? `No. ${a.seed}` : '', b: b.seed != null ? `No. ${b.seed}` : '' },
    { label: 'From', a: a.entry.town || '', b: b.entry.town || '' },
    ...PROFILE.map((p) => ({ label: p.label, a: cap(a.entry[p.key]), b: cap(b.entry[p.key]), both: true })),
    { label: 'Open Round', a: openVotes(a.id), b: openVotes(b.id) },
    { label: lastLabel ? `In the ${lastLabel}` : '', a: lastA || '', b: lastB || '' },
  ]
  return rows.filter((r) => r.label && (r.both ? r.a && r.b : r.a || r.b))
}

// A reader's "Squishmallows/Daycare" is one long word to the browser, which
// then breaks it wherever the column ends. A break is offered after each
// slash, so it wraps there instead.
function breakable(value) {
  const parts = String(value).split('/')
  return parts.map((part, i) => (
    <Fragment key={i}>
      {part}
      {i < parts.length - 1 && (
        <>
          /<wbr />
        </>
      )}
    </Fragment>
  ))
}

function Cell({ value }) {
  return value ? (
    <span>{breakable(value)}</span>
  ) : (
    <span className="tape-none">
      <span aria-hidden="true">–</span>
      <span className="sr-only">not given</span>
    </span>
  )
}

// Two pets before the bell, side by side: who they are in their owners'
// words, where they are from and how they got here. Opened from a matchup
// card. Nothing here is new to the public; it only sets the two beside each
// other. `st` is matchupStanding(); `live` adds the way to vote.
export default function TaleOfTape({ st, round, byId, live, onClose }) {
  const c = useContest()
  const { matchups, totalsByRound } = useBracket(c.rounds, { openRoundId: c.phase === 'voting' ? c.round?.id : null })
  const round1 = c.rounds.find((r) => r.seq === 1)
  const open = useRoundTotals(round1?.id || null, { live: false })
  const prev = c.rounds.find((r) => r.kind === 'bracket' && r.seq === round.seq - 1)
  const label = roundLabel(round.seq, c.bracketSize)
  const a = st.a
  const b = st.b
  const openVotes = (id) => (open.known && open.totals.get(id) ? plural(open.totals.get(id).votes, 'vote') : '')
  const rows = tapeRows({
    a,
    b,
    openVotes,
    lastA: wonLine(a.id, prev, matchups, totalsByRound, byId),
    lastB: wonLine(b.id, prev, matchups, totalsByRound, byId),
    lastLabel: prev ? roundLabel(prev.seq, c.bracketSize) : null,
  })
  const decided = Boolean(st.winner)
  return (
    <Modal
      label={`${a.entry.pet_name} versus ${b.entry.pet_name}: tale of the tape`}
      onClose={onClose}
      className="race-modal tape-modal"
      head={
        <div className="modal-head">
          <div>
            <h2>Tale of the tape</h2>
            <div className="sub">
              {a.entry.pet_name} vs. {b.entry.pet_name} · {label}
            </div>
          </div>
        </div>
      }
    >
      <div className="tape-faces">
        {[a, b].map((side, i) => (
          <a key={side.id} className={`tape-face ${i ? 'b' : 'a'}`} href={`#/pet/${side.entry.id}`} onClick={onClose}>
            <PetPhoto entry={side.entry} width={320} square alt="" />
            <span className="tape-name">{side.entry.pet_name}</span>
          </a>
        ))}
        <span className="tape-vs" aria-hidden="true">
          vs.
        </span>
      </div>
      <dl className="tape-rows">
        {rows.map((r, i) => (
          <div className="tape-row" key={r.label} style={{ '--i': i }}>
            <dt>{r.label}</dt>
            <dd>
              <span className="sr-only">{a.entry.pet_name}: </span>
              <Cell value={r.a} />
            </dd>
            <dd>
              <span className="sr-only">{b.entry.pet_name}: </span>
              <Cell value={r.b} />
            </dd>
          </div>
        ))}
      </dl>
      {live && !decided ? (
        <div className="race-modal-vote">
          <a className="btn btn-primary" href={`#/pet/${a.entry.id}`} onClick={onClose}>
            <span className="btn-clip">Vote {a.entry.pet_name}</span>
          </a>
          <a className="btn btn-primary" href={`#/pet/${b.entry.id}`} onClick={onClose}>
            <span className="btn-clip">Vote {b.entry.pet_name}</span>
          </a>
        </div>
      ) : (
        !decided &&
        round.opens_at && (
          <p className="small muted" style={{ margin: '12px 0 0', textAlign: 'center' }}>
            Voting opens {apWhen(round.opens_at, c.now)}. Every total starts at zero.
          </p>
        )
      )}
      <p className="small muted" style={{ margin: '12px 0 0' }}>
        Answers are each owner&rsquo;s own words. Totals reset every round.
      </p>
    </Modal>
  )
}
