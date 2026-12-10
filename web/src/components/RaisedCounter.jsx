import { fmtInt, fmtMoney, shelterWho } from '../lib/format.js'
import { goalProgress } from '../lib/goal.js'
import { apTime } from '../lib/format.js'
import { withUtm } from './Sponsor.jsx'
import { useRollingNumber } from '../lib/hooks.js'
import { useContest } from './ContestContext.jsx'

export default function RaisedCounter() {
  const { stats, contest, phase, shelters, match, matches, now } = useContest()
  // The share of sales plus whatever sponsors have matched: all of it goes
  // to the shelters.
  const matched = Number(stats?.match_cents ?? 0)
  const cents = Number(stats?.shelter_cents ?? 0) + matched
  const matchers = [...new Set((matches || []).filter((m) => new Date(m.starts_at) <= now).map((m) => m.sponsor_name))]
  const shown = useRollingNumber(Number(cents))
  const entries = useRollingNumber(Number(stats?.entries ?? 0))
  const votes = useRollingNumber(Number(stats?.votes ?? 0) + Number(stats?.free_votes ?? 0))
  if (!contest) return null
  const split = stats?.beneficiary_split_pct ?? contest.beneficiary_split_pct
  const goal = goalProgress(cents, contest.shelter_goal_cents)
  return (
    <section className="raised" aria-label="Money raised for shelters">
      <div>
        <div className="raised-amount" aria-hidden="true">
          {/* Tabular digits so the roll doesn't jitter; the comma set
              proportionally, since Schibsted's tabular comma is a figure wide. */}
          {fmtMoney(shown, { whole: true })
            .split(/(,)/)
            .map((part, i) => (part === ',' ? <span key={i} className="raised-sep">,</span> : part))}
        </div>
        <div className="raised-label">
          <span className="sr-only">{fmtMoney(Number(cents), { whole: true })} </span>
          raised for {shelterWho(shelters)}
        </div>
        {matched > 0 && (
          <div className="raised-matched">
            Includes {fmtMoney(matched, { whole: true })} matched by {matchers.join(' and ') || 'sponsors'}.
          </div>
        )}
        {goal && (
          <div className="raised-goal">
            <div
              className="raised-bar"
              role="progressbar"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={goal.pct}
              aria-label={`${goal.pct}% of the ${fmtMoney(goal.goal, { whole: true })} goal`}
            >
              <span style={{ width: `${goal.pct}%` }} />
            </div>
            <div className="raised-goal-label">
              {goal.reached
                ? `Goal of ${fmtMoney(goal.goal, { whole: true })} reached. Thank you.`
                : `${goal.pct}% of our ${fmtMoney(goal.goal, { whole: true })} goal`}
            </div>
          </div>
        )}
      </div>
      <div>
        <p style={{ margin: '0 0 8px', fontSize: 15 }}>
          {split}% of every vote pack goes straight to {shelters?.length === 1 ? shelters[0].name : 'our partner shelters'}.
          {phase === 'complete' ? ' The final total, after refunds.' : ' The counter updates as votes come in.'}
        </p>
        {match && phase === 'voting' && (
          <p className="raised-match" style={{ margin: '0 0 8px', fontSize: 15 }}>
            <strong>
              {match.sponsor_url ? (
                <a href={withUtm(match.sponsor_url)} target="_blank" rel="noopener noreferrer sponsored">
                  {match.sponsor_name}
                </a>
              ) : (
                match.sponsor_name
              )}
            </strong>{' '}
            is matching every vote pack until {apTime(match.ends_at)}, up to {fmtMoney(match.cap_cents, { whole: true })}.
          </p>
        )}
        <div className="raised-facts">
          <span>
            <b>{fmtInt(entries)}</b> pets entered
          </span>
          <span>
            <b>{fmtInt(votes)}</b> votes cast
          </span>
        </div>
      </div>
    </section>
  )
}
