import { NEWSROOM } from '../config.js'
import { useContest } from '../components/ContestContext.jsx'
import Confetti from '../components/Confetti.jsx'
import { CrownMark } from '../components/Scoreboard.jsx'
import PetPhoto from '../components/PetPhoto.jsx'
import RaisedCounter from '../components/RaisedCounter.jsx'
import FinaleCard from '../components/FinaleCard.jsx'
import ShareTools from '../components/ShareTools.jsx'
import ShareImageButton from '../components/ShareImageButton.jsx'
import { championRoad, finalFour, roadSummary } from '../lib/championRoad.js'
import { useBracket, useContestTotals, useEntries, useSideAwards } from '../lib/data.js'
import { CLUB_TIERS, clubLabel } from '../lib/milestones.js'
import { apDate, capFirst, fmtInt, fmtMoney, plural, shelterWho } from '../lib/format.js'
import { useDocumentTitle } from '../lib/hooks.js'
import { finalSeq } from '../lib/rounds.js'
import { BracketBoard } from './Bracket.jsx'

// On the sun field, pieces that show against it.
const ON_SUN = ['#1f4b45', '#3a867c', '#ffffff', '#2b655d', '#fcefd0']

// Addressed directly: "Thank you, Marathon County", never "Thank you, the Example Valley".
const PLACE = NEWSROOM.region.replace(/^the /i, '')

// The story of the win in a line, under the name.
function story(seed, size) {
  if (seed === 1) return 'The top seed holds on'
  if (seed > size / 2) return `A No. ${seed} seed takes the crown`
  return `No. ${seed} seed takes the crown`
}

export function Champion({ c, byId }) {
  const { matchups, totalsByRound } = useBracket(c.rounds)
  const final = c.rounds.find((r) => r.seq === finalSeq(c.bracketSize))
  const m = final && matchups.find((x) => x.round_id === final.id)
  const champ = m?.winner_entry_id ? byId.get(m.winner_entry_id) : null
  const runnerUp = champ && byId.get(m.entry_a_id === champ.id ? m.entry_b_id : m.entry_a_id)
  if (!champ) return null
  const road = championRoad({ champId: champ.id, rounds: c.rounds, matchups, totalsByRound, byId, bracketSize: c.bracketSize })
  const sum = roadSummary(road)
  const four = finalFour({ rounds: c.rounds, matchups, totalsByRound, byId, bracketSize: c.bracketSize })
  const last = road[road.length - 1]
  // The title match, as it finished. Shown once its published counts are in.
  const score = last && !last.walkover && last.seq === final.seq && last.votes + last.against > 0 ? last : null
  // A staged reveal: the photo settles and the crown drops onto it, then
  // the name lands a beat later, so "is…" has its answer arrive.
  return (
    <>
    <section className="champion" aria-labelledby="champ-title">
      <Confetti colors={ON_SUN} />
      <div className="champ-photo">
        <PetPhoto entry={champ} width={800} eager />
        <CrownMark size={64} />
      </div>
      <div className="champ-copy">
        <h2 id="champ-title">{champ.pet_name}</h2>
        <p className="champ-meta">
          {c.contest.year} champion · {story(champ.seed, c.bracketSize)}
        </p>
        <p>
          {champ.pet_name}, of {champ.town}, is the {c.contest.name}
          {runnerUp ? `, beating ${runnerUp.pet_name} in the Championship` : ''}.
          {c.stats ? ` Together, voters raised ${fmtMoney(c.stats.shelter_cents, { whole: true })} for ${shelterWho(c.shelters)}.` : ''}
        </p>
        {score && (
          <dl className="champ-score" aria-label="The Championship, final count">
            <div className="won">
              <dt>{champ.pet_name}</dt>
              <dd>{fmtInt(score.votes)}</dd>
            </div>
            <div>
              <dt>{runnerUp?.pet_name || 'Runner-up'}</dt>
              <dd>{fmtInt(score.against)}</dd>
            </div>
          </dl>
        )}
        <a className="btn btn-primary" href={`#/pet/${champ.id}`}>
          See {champ.pet_name}&rsquo;s page
        </a>
      </div>
    </section>
    {road.length > 0 && (
      <section className="champ-road" aria-labelledby="road-title">
        <div className="champ-road-head">
          <h2 id="road-title">The road to the crown</h2>
          <p>
            {capFirst(plural(sum.wins, 'win'))}, {fmtInt(sum.votes)} bracket votes
            {sum.upsets > 0 ? `, ${plural(sum.upsets, 'better seed')} beaten` : ''}
            {sum.closest && road.length > 1 ? `. The closest: ${sum.closest.margin === 0 ? 'a tie, settled by seed' : `${plural(sum.closest.margin, 'vote')}`} in the ${sum.closest.label}` : ''}.
          </p>
        </div>
        <ol className="road-stops">
          {road.map((s) => (
            <li key={s.seq} className={s.seq === final.seq ? 'final' : undefined}>
              <span className="road-round">{s.label}</span>
              {s.opponent ? (
                <a className="road-opp" href={`#/pet/${s.opponent.id}`}>
                  <PetPhoto entry={s.opponent} width={160} square alt="" />
                  <span>
                    <span className="road-beat">beat</span> {s.opponent.pet_name}
                    {s.seed != null && <span className="road-seed"> No. {s.seed}</span>}
                  </span>
                </a>
              ) : (
                <span className="road-opp none">Advanced: the opponent left the contest</span>
              )}
              {!s.walkover && (
                <span className="road-count" aria-label={`${fmtInt(s.votes)} votes to ${fmtInt(s.against)}`}>
                  {fmtInt(s.votes)}
                  <span aria-hidden="true">&ndash;</span>
                  {fmtInt(s.against)}
                </span>
              )}
              {s.upset && <span className="road-tag">Upset</span>}
            </li>
          ))}
        </ol>
      </section>
    )}
    {four.length > 0 && (
      <section className="champ-four" aria-labelledby="four-title">
        <div className="champ-road-head">
          <h2 id="four-title">The rest of the Final Four</h2>
          <p>{capFirst(plural(four.length, 'pet'))} came within a round or two of the crown.</p>
        </div>
        <ul className="four-list">
          {four.map((f) => (
            <li key={f.entry.id}>
              <a className="four-card" href={`#/pet/${f.entry.id}`}>
                <PetPhoto entry={f.entry} width={320} square alt="" />
                <span className="four-body">
                  <span className="four-title">{f.runnerUp ? 'Runner-up' : 'Final Four'}</span>
                  <span className="four-name">{f.entry.pet_name}</span>
                  <span className="four-meta">
                    {f.entry.seed != null ? `No. ${f.entry.seed} seed` : ''}
                    {f.entry.seed != null && f.entry.town ? ' · ' : ''}
                    {f.entry.town || ''}
                  </span>
                  <span className="four-line">
                    {capFirst(plural(f.wins, 'bracket win'))}, {fmtInt(f.votes)} bracket votes.
                    {f.exit.beatenBy ? ` Fell to ${f.exit.beatenBy.pet_name} in the ${f.exit.label}, ${fmtInt(f.exit.votes)} to ${fmtInt(f.exit.against)}.` : ''}
                  </span>
                </span>
              </a>
            </li>
          ))}
        </ul>
      </section>
    )}
    <section className="champ-share" aria-label={`Share ${champ.pet_name}`}>
      <ShareTools entry={champ} contestName={c.contest?.name} title={`Share the ${c.contest.year} champion`} extra={<ShareImageButton entry={champ} />} compact />
    </section>
    </>
  )
}

const AWARD = { dog: 'Best Dog', cat: 'Best Cat', other: 'Best Other' }

export function SideAwards({ c, byId }) {
  const round1Done = c.rounds.some((r) => r.seq === 1 && r.status === 'resolved')
  const awards = useSideAwards(c.contest?.id, round1Done)
  if (!awards.length) return null
  const order = ['dog', 'cat', 'other']
  return (
    <section className="section" aria-labelledby="awards-title">
      <div className="section-head">
        <div>
          <h2 id="awards-title">Best in species</h2>
          <p className="section-count">Side awards, from Open Round votes</p>
        </div>
      </div>
      <div className="awards">
        {[...awards]
          .sort((a, b) => order.indexOf(a.species) - order.indexOf(b.species))
          .map((a) => (
            <a className="award" key={a.species} href={`#/pet/${a.entry_id}`}>
              <PetPhoto entry={byId.get(a.entry_id) || { pet_name: a.pet_name }} width={200} square alt="" />
              <span>
                <span className="award-title">{AWARD[a.species] || 'Best'}</span>
                <span className="award-name" style={{ display: 'block' }}>
                  {a.pet_name}
                </span>
                <span className="small muted">{fmtInt(a.votes)} Open Round votes</span>
              </span>
            </a>
          ))}
      </div>
    </section>
  )
}

// The milestone clubs at the finish: how many pets reached each one over
// the whole contest, highest club first, and the pets in the top club.
function ClubSummary({ c, entries }) {
  const totals = useContestTotals(c.rounds)
  if (!totals.size || !entries.length) return null
  const count = (tier) => entries.filter((e) => (totals.get(e.id) || 0) >= tier).length
  const reached = [...CLUB_TIERS].reverse().filter((t) => count(t) > 0)
  if (!reached.length) return null
  const top = reached[0]
  const topPets = entries.filter((e) => (totals.get(e.id) || 0) >= top).sort((a, b) => (totals.get(b.id) || 0) - (totals.get(a.id) || 0))
  const anyClub = count(CLUB_TIERS[0])
  return (
    <section className="section" aria-labelledby="clubs-title">
      <div className="section-head">
        <div>
          <h2 id="clubs-title">The clubs</h2>
          <p className="section-count">
            {fmtInt(anyClub)} of {fmtInt(entries.length)} pets earned a badge, counting every round
          </p>
        </div>
      </div>
      <ul className="club-tally">
        {reached.slice(0, 4).map((t) => (
          <li key={t}>
            <span className="club-tally-n">{fmtInt(count(t))}</span>
            <span className="club-tally-label">
              <span aria-hidden="true">🏅</span> {clubLabel(t)}
            </span>
          </li>
        ))}
      </ul>
      <p className="club-top">
        In the {clubLabel(top)}:{' '}
        {topPets.slice(0, 6).map((e, i) => (
          <span key={e.id}>
            {i > 0 && (i === Math.min(topPets.length, 6) - 1 ? ' and ' : ', ')}
            <a href={`#/pet/${e.id}`}>{e.pet_name}</a>
          </span>
        ))}
        {topPets.length > 6 ? `, and ${fmtInt(topPets.length - 6)} more` : ''}.
      </p>
    </section>
  )
}

export default function Results() {
  const c = useContest()
  const { entries, byId } = useEntries(c.contest?.id)
  useDocumentTitle(`Results — ${NEWSROOM.name}`)

  if (c.phase !== 'complete') {
    return (
      <div className="wrap section">
        <div className="card">
          <h1 style={{ fontSize: 30 }}>No champion yet</h1>
          <p style={{ marginTop: 10 }}>
            {c.phase === 'coming'
              ? `The contest starts when entries open ${apDate(c.contest.submissions_open_at)}. Results post here when the Championship closes.`
              : 'The contest is still under way. Results post here when the Championship closes.'}
          </p>
          <a className="btn btn-primary" href={c.phase === 'coming' ? '#/enter' : '#/bracket'}>
            {c.phase === 'coming' ? 'How to enter' : 'See the bracket'}
          </a>
        </div>
      </div>
    )
  }

  return (
    <div className="wrap">
      <div className="section" style={{ paddingBottom: 12 }}>
        {/* Above the heading, so "is…" runs straight into its answer. */}
        <FinaleCard where="results" />
        <h1 style={{ fontSize: 'clamp(30px, 6vw, 46px)', marginBottom: 18 }}>And the cutest pet in {NEWSROOM.region} is…</h1>
        <Champion c={c} byId={byId} />
      </div>
      <div className="section" style={{ paddingTop: 12 }}>
        <RaisedCounter />
      </div>
      <SideAwards c={c} byId={byId} />
      <ClubSummary c={c} entries={entries} />
      <section className="section" aria-labelledby="final-title">
        <div className="section-head">
          <h2 id="final-title">The final bracket</h2>
        </div>
        <BracketBoard c={c} byId={byId} />
      </section>
      <section className="section">
        <div className="card sun">
          <h2 style={{ fontSize: 22 }}>Thank you, {PLACE}</h2>
          <p style={{ margin: '8px 0 0' }}>
            Every vote pack sent {c.contest.beneficiary_split_pct}% to our partner shelters. See you next year, and in the meantime,{' '}
            <a href="#/shelters">meet some pets who need a home</a>.
          </p>
        </div>
      </section>
    </div>
  )
}
