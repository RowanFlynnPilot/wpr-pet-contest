import { useEffect, useMemo, useState } from 'react'
import { NEWSROOM, SPONSORS } from '../config.js'
import { useContest } from '../components/ContestContext.jsx'
import MatchupCard from '../components/MatchupCard.jsx'
import LiveStage, { STAGE_MAX } from '../components/LiveStage.jsx'
import RoundPulse from '../components/RoundPulse.jsx'
import { ReplayButton, ResultsCard } from '../components/ResultsReveal.jsx'
import AdoptSpotlight from '../components/AdoptSpotlight.jsx'
import Sponsor, { showsSlot } from '../components/Sponsor.jsx'
import Countdown from '../components/Countdown.jsx'
import ActivityTicker from '../components/ActivityTicker.jsx'
import { useBracket, useEntries, useRoundTotals } from '../lib/data.js'
import { apDate, apDateTime, apTime, period } from '../lib/format.js'
import { useDocumentTitle, useMediaQuery } from '../lib/hooks.js'
import { advancing, rankOpenRound } from '../lib/rank.js'
import { bracketSkeleton, projectedPairings, roundLabel } from '../lib/rounds.js'
import { Champion } from './Results.jsx'
import { CrownMark } from '../components/Scoreboard.jsx'
import PetPhoto from '../components/PetPhoto.jsx'

function when(col, phase) {
  const r = col.round
  if (!r) return 'Still to come'
  if (r.status === 'open') return phase === 'voting' ? `Voting now · closes ${apTime(r.closes_at)} ${apDate(r.closes_at, { weekday: false })}` : 'Voting closed'
  if (r.status === 'pending') return `Opens ${apDate(r.opens_at, { weekday: false })}`
  return 'Final'
}

// A slot not yet played, with the two pets headed for it. Faded and dashed
// while a feeder is still open: it is where things stand, and says so.
function NextUp({ sides }) {
  const open = sides.some((s) => s && !s.through)
  return (
    <div className={`matchup matchup-next${open ? ' is-open' : ''}`} role="group" aria-label={open ? 'This matchup if voting ended now' : 'The next matchup'}>
      <div className="matchup-next-head">{open ? 'If voting ended now' : 'Up next'}</div>
      {sides.map((s, i) =>
        s ? (
          <a key={i} className={`matchup-next-side${s.through ? ' through' : ''}`} href={`#/pet/${s.entry.id}`}>
            <PetPhoto entry={s.entry} width={80} square alt="" />
            <span className="matchup-next-name">{s.entry.pet_name}</span>
            <span className="matchup-next-tag">{s.through ? 'Through' : 'Leads'}</span>
          </a>
        ) : (
          <div key={i} className="matchup-next-side empty">
            To be decided
          </div>
        ),
      )}
    </div>
  )
}

// `staged`: the live round is drawn large above (LiveStage), so here its
// cards only keep the count, and a phone opens on the round before it.
export function BracketBoard({ c, byId, projected = null, focus = null, staged = false }) {
  const wide = useMediaQuery('(min-width: 1000px)')
  const openId = c.phase === 'voting' && c.round?.kind === 'bracket' ? c.round.id : null
  const { matchups, totalsByRound } = useBracket(c.rounds, { openRoundId: openId })
  const cols = useMemo(() => bracketSkeleton(c.bracketSize, c.rounds, matchups), [c.bracketSize, c.rounds, matchups])
  const openCol = cols.find((col) => col.round?.status === 'open')
  const defaultSeq = ((staged && openCol && cols.find((col) => col.seq === openCol.seq - 1)) || openCol || [...cols].reverse().find((col) => col.round) || cols[0])?.seq
  const [pick, setPick] = useState(null)
  const selected = pick ?? defaultSeq
  // A link to one matchup (#/bracket?m=<id>, from the kickoff band): bring it
  // into view once, when it has been drawn, and mark it. The slot itself is
  // display: contents, so the card inside is what scrolls.
  const found = Boolean(focus) && matchups.some((m) => m.id === focus)
  useEffect(() => {
    if (!found) return undefined
    const t = setTimeout(() => document.getElementById(`matchup-${focus}`)?.firstElementChild?.scrollIntoView({ block: 'center' }), 350)
    return () => clearTimeout(t)
  }, [found, focus])

  // Slots two at a time, so a poster can join each pair toward the next round.
  const pairs = (slots) => slots.reduce((out, m, i) => (i % 2 ? out[out.length - 1].push([m, i]) : out.push([[m, i]]), out), [])
  // The wrapper is display: contents; it only carries --row for the stagger.
  // An empty slot whose two feeders are being played (or are decided) shows
  // who would meet in it: the next round as it stands, never a result.
  const preview = (col, slot) => {
    const prev = cols.find((x) => x.seq === col.seq - 1)
    if (!prev || projected) return null
    const sides = [prev.slots[slot * 2], prev.slots[slot * 2 + 1]].map((f) => advancing(f, f ? totalsByRound.get(f.round_id) : null, byId))
    return sides.some(Boolean) ? sides : null
  }
  const onStage = (col) => staged && col.round?.id === openId
  const renderSlot = (col, m, slot) => (
    <div className={`bracket-slot${m && m.id === focus && !onStage(col) ? ' is-focus' : ''}`} id={m && !onStage(col) ? `matchup-${m.id}` : undefined} style={{ '--row': slot }} key={m?.id || slot}>
      {projected && col.seq === 2 ? (
        <MatchupCard projected={projected[slot]} byId={byId} />
      ) : !m && preview(col, slot) ? (
        <NextUp sides={preview(col, slot)} />
      ) : (
        <MatchupCard matchup={m} totals={m ? totalsByRound.get(m.round_id) : null} byId={byId} round={col.round} live={Boolean(m) && col.round?.id === openId} quiet={onStage(col)} />
      )}
    </div>
  )
  const finalCol = cols[cols.length - 1]
  const finalMatch = finalCol?.slots[0]
  const champion = finalMatch?.winner_entry_id ? byId.get(finalMatch.winner_entry_id) : null

  const renderCol = (col, i = 0) => (
    <div className="bracket-col" key={col.seq} style={{ '--col': wide ? i : 0 }} role={wide ? undefined : 'tabpanel'} id={`round-panel-${col.seq}`} aria-labelledby={wide ? undefined : `round-tab-${col.seq}`}>
      <div className="bracket-col-head">
        <span>{col.label}</span>
        <span className="when">
          {projected && col.seq === 2 ? (c.overtime ? 'If Last Chance ended now' : 'If voting ended now') : when(col, c.phase)}
          {col.round?.status === 'resolved' && col.slots.some((m) => m?.winner_entry_id) && <ReplayButton round={col.round} byId={byId} />}
        </span>
      </div>
      <div className="bracket-col-body">
        {wide
          ? pairs(col.slots).map((pair, p) => (
              <div className={`bracket-pair${pair.length === 1 ? ' solo' : ''}`} key={p}>
                {pair.map(([m, slot]) => renderSlot(col, m, slot))}
              </div>
            ))
          : col.slots.map((m, slot) => renderSlot(col, m, slot))}
      </div>
    </div>
  )

  if (wide) {
    return (
      // The round of 16 carries the most names, the crown the fewest.
      <div
        className="bracket desktop poster"
        style={{ gridTemplateColumns: `minmax(0, 1.3fr) repeat(${cols.length - 1}, minmax(0, 1fr)) minmax(0, 0.8fr)` }}
      >
        {cols.map(renderCol)}
        <div className="bracket-col bracket-crown" style={{ '--col': cols.length }}>
          <div className="bracket-col-head">
            <span>The crown</span>
          </div>
          <div className="bracket-col-body">
            <div className={`crown-slot${champion ? ' won' : ''}`}>
              <CrownMark size={44} />
              {champion ? (
                <a href={`#/pet/${champion.id}`} className="crown-pet">
                  <span className="sb-face">
                    <PetPhoto entry={champion} width={160} square alt="" />
                  </span>
                  <span className="crown-name">{champion.pet_name}</span>
                </a>
              ) : (
                <span className="crown-wait">Winner takes the crown</span>
              )}
            </div>
          </div>
        </div>
      </div>
    )
  }
  return (
    <>
      <div className="round-tabs" role="tablist" aria-label="Rounds">
        {cols.map((col) => (
          <button
            key={col.seq}
            type="button"
            role="tab"
            id={`round-tab-${col.seq}`}
            aria-selected={selected === col.seq}
            aria-controls={`round-panel-${col.seq}`}
            className="round-tab"
            onClick={() => setPick(col.seq)}
          >
            {col.label}
            {col.round?.id === openId && <span className="live" aria-label="(live)" />}
          </button>
        ))}
      </div>
      <div className="bracket">{cols.filter((col) => col.seq === selected).map(renderCol)}</div>
    </>
  )
}

export default function Bracket({ route }) {
  const focus = /^[\w-]{36}$/.test(route?.params?.m || '') ? route.params.m : null
  const c = useContest()
  const { entries, byId } = useEntries(c.contest?.id)
  const round1 = c.rounds.find((r) => r.seq === 1)
  const hasBracket = c.rounds.some((r) => r.kind === 'bracket')
  const projecting = !hasBracket && round1?.status === 'open'
  const r1 = useRoundTotals(projecting ? round1.id : null)
  const projected = useMemo(() => {
    if (!projecting) return null
    const ranked = rankOpenRound(entries, r1.totals).map((r) => r.entry.id)
    const pairs = projectedPairings(ranked, c.bracketSize)
    return pairs.length ? pairs : null
  }, [projecting, entries, r1.totals, c.bracketSize])
  useDocumentTitle(`The bracket — ${NEWSROOM.name}`)

  const liveBracketRound = c.phase === 'voting' && c.round?.kind === 'bracket' ? c.round : null
  const label = c.round ? roundLabel(c.round.seq, c.bracketSize) : null
  // The adoptable pet belongs to the bracket round being played, or the next one set.
  // The last rounds have one or two matchups: they get the top of the page.
  const { matchups } = useBracket(liveBracketRound ? c.rounds : [], { openRoundId: liveBracketRound?.id || null })
  const liveCount = liveBracketRound ? matchups.filter((m) => m.round_id === liveBracketRound.id).length : 0
  const staged = liveCount > 0 && liveCount <= STAGE_MAX
  const spotRound = liveBracketRound || c.rounds.find((r) => r.kind === 'bracket' && r.status !== 'resolved') || null

  let dek
  if (c.phase === 'complete') dek = null
  else if (projecting && c.overtime)
    dek = `${period(`Seeds 1 to ${c.safeSize} are set. The last seed goes to the Last Chance winner when voting closes ${apDateTime(round1.overtime_closes_at)}`)} Here’s how the bracket would look if Last Chance ended now.`
  else if (projecting) dek = `${period(`The bracket is set when the Open Round closes ${apDateTime(round1.closes_at)}`)} Here’s how it would look if voting ended now.`
  else if (liveBracketRound) dek = `The ${label} is live. Totals started at zero; the pet with more votes at the buzzer moves on. Ties go to the better seed.`
  else if (hasBracket) dek = 'Every head-to-head so far. Totals reset at the start of every round.'
  else
    dek = c.lastChanceOn
      ? `The top ${c.safeSize} pets from the Open Round make the bracket, and the Last Chance winner takes the last spot.`
      : `The top ${c.bracketSize} pets from the Open Round make the bracket.`

  return (
    <div className="wrap section" style={{ paddingTop: 24 }}>
      <div className="section-head">
        <div>
          <h1 style={{ fontSize: 'clamp(30px, 6vw, 46px)' }}>{c.phase === 'complete' ? 'Champion crowned' : projecting ? 'The projected bracket' : 'The bracket'}</h1>
          {dek && <p className="dek">{dek}</p>}
        </div>
        {liveBracketRound && <Countdown to={liveBracketRound.closes_at} label={`${label} closes in`} />}
      </div>

      {c.phase === 'complete' && (
        <div style={{ marginBottom: 24 }}>
          <Champion c={c} byId={byId} />
        </div>
      )}

      {showsSlot(SPONSORS.bracket) && (
        <div style={{ marginBottom: 16 }}>
          <Sponsor sponsor={SPONSORS.bracket} slot="bracket" full line />
        </div>
      )}

      {staged && <LiveStage round={liveBracketRound} byId={byId} focus={focus} />}

      {hasBracket && <ResultsCard byId={byId} />}

      {liveBracketRound && <RoundPulse round={liveBracketRound} byId={byId} />}

      {liveBracketRound && (
        <div style={{ marginBottom: 16 }}>
          <ActivityTicker roundId={liveBracketRound.id} byId={byId} />
        </div>
      )}

      {!hasBracket && !projected ? (
        <div className="empty card plain">
          <h2>No bracket yet</h2>
          <p>
            {c.phase === 'coming'
              ? period(`Entries open ${apDate(c.contest.submissions_open_at)}. The top ${c.safeSize} from the Open Round make the bracket${c.lastChanceOn ? ', and the Last Chance winner takes the last spot' : ''}`)
              : c.phase === 'submissions'
              ? 'Entries are still coming in. The bracket is built from the Open Round results.'
              : 'The bracket appears once the Open Round has enough votes to project it.'}
          </p>
        </div>
      ) : (
        <>
          {staged && <h2 className="stage-after">How they got here</h2>}
          <BracketBoard c={c} byId={byId} projected={projected} focus={focus} staged={staged} />
        </>
      )}

      {/* Under the board, never above it: the matchups are what the page is for. */}
      {hasBracket && c.phase !== 'complete' && <AdoptSpotlight round={spotRound} />}
    </div>
  )
}
