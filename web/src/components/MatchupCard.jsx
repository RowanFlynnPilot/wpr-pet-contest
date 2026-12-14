import { useState } from 'react'
import { finalHour, finalMinutes, tooClose } from '../lib/finalHour.js'
import { useBracket, useRoundHourly } from '../lib/data.js'
import { apTime, fmtInt } from '../lib/format.js'
import { hottestMatchup, recentSince, recentVotes } from '../lib/race.js'
import { useRollingNumber } from '../lib/hooks.js'
import { useLeadChange, useVoteBump } from '../lib/leadChange.js'
import { isUpset, matchupStanding } from '../lib/rank.js'
import { Check } from './Icons.jsx'
import { Lamp } from './Scoreboard.jsx'
import { useContest } from './ContestContext.jsx'
import PetPhoto from './PetPhoto.jsx'
import RaceModal from './RaceModal.jsx'
import TaleOfTape from './TaleOfTape.jsx'
import VoteButton from './VoteButton.jsx'

// A side that names an entry the public cannot see was disqualified or withdrawn (every
// approved entry is loaded). "TBD" is only for a slot not yet decided.
const sideName = (side) => side.entry?.pet_name || (side.id ? 'Removed' : 'TBD')

function Side({ side, cls, share, showVotes, seedOverride, recent = 0, since = '', lead = false, took = false, live = false, base = 0, big = false }) {
  const e = side.entry
  // The count rolls to each new total as the polls land.
  const votes = useRollingNumber(side.votes || 0)
  // A pack landing while the reader watches: "+25" lifts off the count and the bar pulses.
  const bump = useVoteBump(side.id || null, side.votes || 0, base, live)
  return (
    <div className={`matchup-side ${cls}${lead ? ' lead' : ''}${took ? ' took' : ''}`}>
      <span className="matchup-seed" aria-label={`Seed ${seedOverride ?? side.seed ?? ''}`}>
        {seedOverride ?? side.seed ?? '–'}
      </span>
      <PetPhoto entry={e} width={big ? 480 : 120} square alt="" />
      {/* In front right now: a gold ring on the face and a small crown. */}
      {lead && (
        <svg className="matchup-crown" width="18" height="14" viewBox="0 0 18 14" aria-hidden="true">
          <path d="M1 12.5h16L16 3.5l-4 3.6L9 1 6 7.1 2 3.5z" />
        </svg>
      )}
      <span className="matchup-name">
        {e ? <a href={`#/pet/${e.id}`}>{e.pet_name}</a> : sideName(side)}
        {lead && <span className="sr-only"> (leading)</span>}
        {cls.includes('won') && (
          <>
            <Check size={14} />
            <span className="sr-only"> (won)</span>
          </>
        )}
      </span>
      {showVotes && (
        <span className="matchup-votes">
          {recent > 0 && (
            <span className="matchup-recent" title={`${fmtInt(recent)} since ${since}`}>
              +{fmtInt(recent)}
              <span className="sr-only"> since {since}, of </span>
            </span>
          )}
          {fmtInt(votes)}
          <span className="sr-only"> votes</span>
          {bump && (
            <span className="matchup-bump" key={bump.k} aria-hidden="true">
              +{fmtInt(bump.n)}
            </span>
          )}
        </span>
      )}
      {showVotes && <span className={`bar${bump ? ' landed' : ''}`} style={{ width: `${share}%` }} aria-hidden="true" />}
    </div>
  )
}

// One head-to-head. `live` adds vote buttons; `projected` draws a pairing
// that does not exist yet ("if voting ended now"). `big` is the card on the
// bracket's stage (components/LiveStage.jsx): the two pets side by side,
// faces large. `quiet` is the same matchup in the board under the stage:
// the count and nothing to press, so the page has one place to vote.
export default function MatchupCard({ matchup, totals, byId, round, live = false, projected = null, big = false, quiet = false }) {
  const c = useContest()
  const [racing, setRacing] = useState(false)
  const [taping, setTaping] = useState(false)
  // Before the early returns below, as hooks must be: the lead changing
  // hands on a live card lights it for a few seconds.
  const now = matchup && !projected ? matchupStanding(matchup, totals || new Map(), byId) : null
  // On a live card, each pet's votes lately (lib/race.js): who is coming.
  const hourly = useRoundHourly(live ? round : null)
  const lately = recentSince(c.now)
  const since = apTime(new Date(lately))
  const recent = (id) => (live ? recentVotes(hourly, id, lately) : 0)
  // The busiest matchup of the round lately wears a lamp. The same stores
  // the bracket already polls: no extra requests.
  const { matchups: all } = useBracket(live ? c.rounds : [], { openRoundId: c.phase === 'voting' ? c.round?.id : null })
  const roundId = round?.id
  const hottest = live && roundId ? hottestMatchup(hourly, all.filter((m) => m.round_id === roundId), lately) : null
  const flipped = useLeadChange(matchup?.id || null, now ? now[now.leader].id : null, now ? now.a.votes + now.b.votes : 0, live && !now?.winner)
  if (projected) {
    const a = { entry: byId.get(projected.a.id), votes: 0 }
    const b = { entry: byId.get(projected.b.id), votes: 0 }
    return (
      <div className="matchup">
        <Side side={a} cls="a" seedOverride={projected.a.seed} />
        <Side side={b} cls="b" seedOverride={projected.b.seed} />
      </div>
    )
  }
  if (!matchup) return <div className="matchup matchup-tbd">Winners meet here</div>

  const s = now
  const total = s.a.votes + s.b.votes
  const share = (v) => (total ? Math.max(4, Math.round((v / total) * 100)) : 0)
  const decided = Boolean(s.winner)
  const cls = (key) => {
    if (!decided) return key
    const id = key === 'a' ? s.a.id : s.b.id
    return `${key} ${s.winner === id ? 'won' : 'lost'}`
  }
  const names = `${sideName(s.a)} versus ${sideName(s.b)}`
  const walkover = !decided && s.a.id && s.b.id && Boolean(s.a.entry) !== Boolean(s.b.entry)
  // The worse seed ahead (or through): the lamp lights on the card.
  const upset = (live || decided) && s.a.entry && s.b.entry && isUpset(s)
  const remaining = s.a.entry || s.b.entry
  // In the round's final hour, a matchup one pack or so apart says so.
  const close = live && Boolean(finalHour(c)) && tooClose(s)
  // The race hour by hour, on a card of its own, once there is one to show.
  const hot = live && !decided && !flipped && hottest?.id === matchup.id
  // Who is in front on a live card (a tie goes to the better seed, as it would at the buzzer).
  const leading = live && !decided && total > 0 && s.a.entry && s.b.entry ? s.leader : null
  const lit = !quiet && (upset || close || flipped || hot)
  const hasRace = !quiet && (live || decided) && s.a.entry && s.b.entry && round?.opens_at && total > 0
  // A round's first minutes: two zeros and two empty bars read as a dead
  // card, so the card says what the next vote does instead.
  const fresh = !quiet && live && !decided && total === 0 && s.a.entry && s.b.entry
  // The two side by side, in their owners' words: on every card with both
  // pets, a round not yet open included, where it is the preview.
  const hasTape = !quiet && Boolean(s.a.entry && s.b.entry && round)
  return (
    <div className={`matchup${big ? ' is-big' : ''}${live ? ' is-live' : ''}${upset ? ' is-upset' : ''}${close ? ' is-close' : ''}${close && finalMinutes(c) ? ' is-final' : ''}${hot ? ' is-hot' : ''}${flipped ? ' lead-changed' : ''}`} role="group" aria-label={names}>
      <Side side={s.a} cls={cls('a')} share={share(s.a.votes)} showVotes={live || decided} recent={recent(s.a.id)} since={since} lead={leading === 'a'} took={Boolean(flipped) && flipped === s.a.id} live={live && !decided} base={total} big={big} />
      <Side side={s.b} cls={cls('b')} share={share(s.b.votes)} showVotes={live || decided} recent={recent(s.b.id)} since={since} lead={leading === 'b'} took={Boolean(flipped) && flipped === s.b.id} live={live && !decided} base={total} big={big} />
      {walkover && (
        <p className="matchup-foot small muted" style={{ margin: 0 }}>
          {remaining.pet_name} advances: its opponent is out of the contest.
        </p>
      )}
      {/* The race link and the lamps share a row, so a lit lamp never makes
          one card of a row taller than its neighbours. */}
      {(hasRace || lit || fresh || hasTape) && (
        <div className="matchup-meta">
          {fresh && <p className="matchup-fresh">No votes yet. The first one takes the lead.</p>}
          {hasTape && (
            <button type="button" className="matchup-race matchup-tape" onClick={() => setTaping(true)}>
              Tale of the tape
              <span className="sr-only">: {names}</span>
            </button>
          )}
          {hasRace && (
            <button type="button" className="matchup-race" onClick={() => setRacing(true)}>
              {decided ? 'How it was won' : 'The race so far'}
              <span className="sr-only">: {names}</span>
            </button>
          )}
          {lit && (
            <div className="matchup-head">
              {flipped && (
                <span role="status">
                  <Lamp on sr={`Lead change: ${sideName(s[s.leader])} goes in front.`}>
                    Lead change
                  </Lamp>
                </span>
              )}
              {hot && (
                <span className="lamp-hot">
                  <Lamp on sr={`Heating up: ${fmtInt(hottest.votes)} votes since ${since}, the most of any matchup.`}>
                    Heating up
                  </Lamp>
                </span>
              )}
              {close && (
                <Lamp on sr="Too close to call: one vote pack could turn it, in the final hour.">
                  Too close to call
                </Lamp>
              )}
              {upset && (
                <Lamp on sr={decided ? 'Upset: the lower seed won.' : 'Upset: the lower seed leads.'}>
                  {decided ? 'Upset' : 'Upset alert'}
                </Lamp>
              )}
            </div>
          )}
        </div>
      )}
      {taping && <TaleOfTape st={s} round={round} byId={byId} live={live} onClose={() => setTaping(false)} />}
      {racing && <RaceModal st={s} round={round} live={live} onClose={() => setRacing(false)} />}
      {live && !quiet && s.a.entry && s.b.entry && (
        <div className="matchup-foot">
          <VoteButton entry={s.a.entry} round={round} className={big ? 'btn btn-primary' : 'btn btn-ghost btn-sm'}>
            <span className="btn-clip">Vote {s.a.entry.pet_name}</span>
          </VoteButton>
          <VoteButton entry={s.b.entry} round={round} className={big ? 'btn btn-primary' : 'btn btn-ghost btn-sm'}>
            <span className="btn-clip">Vote {s.b.entry.pet_name}</span>
          </VoteButton>
        </div>
      )}
    </div>
  )
}
