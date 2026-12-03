import { useState } from 'react'
import { fromLocalInput, stamp, toLocalInput } from '../lib/datetime.js'
import { roundLabel } from '../lib/rounds.js'
import { useNow } from '../lib/hooks.js'
import { admin, callAdmin, q, SessionError, view } from './adminClient.js'
import { ErrorNote, Stat, TypedConfirm, useAsync, useDesk } from './shared.jsx'
import FinaleSetting from './Finale.jsx'

// Round state changes only through open_submissions / open_round /
// close_round, and each sits behind a typed word: results are irreversible.

// close_round refuses until the deadline plus this settle period, so a buyer
// who paid on time is not refunded because Stripe's webhook was slow.
export const SETTLE_MS = 10 * 60 * 1000
// With Last Chance under way (0032), the Open Round ends when it does.
export const finalizableAt = (round) => new Date(round.overtime_closes_at || round.closes_at).getTime() + SETTLE_MS
// Last Chance can start once the Open Round's own clock has run out and settled.
export const lastChanceFrom = (round) => new Date(round.closes_at).getTime() + SETTLE_MS
export default function Rounds() {
  const { contest, reloadContest, say, onSessionLost } = useDesk()
  const cid = contest.id
  const size = contest.bracket_size || 16
  const rounds = useAsync(() => q(admin.from('rounds').select('*').eq('contest_id', cid).order('seq')), [cid])
  const counts = useAsync(async () => {
    const [p, a] = await Promise.all([
      admin.from('entries').select('id', { count: 'exact', head: true }).eq('contest_id', cid).eq('status', 'pending'),
      admin.from('entries').select('id', { count: 'exact', head: true }).eq('contest_id', cid).eq('status', 'approved'),
    ])
    return { pending: p.count ?? 0, approved: a.count ?? 0 }
  }, [cid])
  const [action, setAction] = useState(null)
  const [closesAt, setClosesAt] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)
  const [after, setAfter] = useState(null)
  const now = useNow(15000)

  const list = rounds.data || []
  const open = list.find((r) => r.status === 'open')
  // Last Chance is owed: the contest has it, the Open Round is open, it has not
  // started, and there are pets below the line (start_last_chance, 0032).
  const lastChanceDue = (r) =>
    Boolean(contest.last_chance_enabled) && r.seq === 1 && r.status === 'open' && !r.overtime_closes_at && (counts.data?.approved ?? 0) > size
  const nextPending = list.find((r) => r.status === 'pending')

  async function run(fn) {
    setBusy(true)
    setError(null)
    try {
      await fn()
      setAction(null)
      await Promise.all([rounds.reload(), counts.reload(), reloadContest()])
    } catch (err) {
      if (err instanceof SessionError) onSessionLost(err.message)
      else setError(err)
    } finally {
      setBusy(false)
    }
  }

  // The Open Round's closing time is set here, once, so the public schedule
  // is right from the announcement on. Prefilled a week after entries close.
  const openSubmissions = () =>
    run(async () => {
      await q(admin.rpc('open_submissions', { p_contest_id: cid, p_round1_closes_at: closesAt ? fromLocalInput(closesAt) : null }))
      say('Submissions are open.')
    })

  function startSubmissions() {
    setClosesAt(toLocalInput(new Date(new Date(contest.submissions_close_at).getTime() + 7 * 24 * 3600 * 1000).toISOString()))
    setAction({ kind: 'submissions' })
  }

  const openRound = (r) =>
    run(async () => {
      const iso = fromLocalInput(closesAt)
      await q(admin.rpc('open_round', { p_round_id: r.id, p_closes_at: iso }))
      say(`${roundLabel(r.seq, size)} is open.`)
    })

  const startLastChance = (r) =>
    run(async () => {
      const iso = closesAt ? fromLocalInput(closesAt) : null
      const pool = await q(admin.rpc('start_last_chance', { p_round_id: r.id, p_closes_at: iso }))
      // The pool's owners have a day: their notes go now.
      let mail = null
      try {
        mail = await callAdmin('notify', {})
      } catch (err) {
        if (err instanceof SessionError) throw err
        mail = { error: err.message }
      }
      say(`Last Chance is on: ${pool} pets race for the last seed.${mail?.error ? ` Email sweep failed: ${mail.error}` : mail?.sent != null ? ` Emails sent: ${mail.sent}.` : ''}`)
    })

  const closeRound = (r) =>
    run(async () => {
      const next = await q(admin.rpc('close_round', { p_round_id: r.id }))
      say(next ? `${roundLabel(r.seq, size)} closed. The next round is built.` : 'Final closed. The contest is complete.')
      // The runbook's post-close checks, done for you.
      const [late, photos] = await Promise.all([
        view(admin.from('late_confirmations').select('*')),
        view(admin.from('rejected_photos_live').select('entry_id').eq('contest_id', cid)),
      ])
      let mail = null
      try {
        mail = await callAdmin('notify', {})
      } catch (err) {
        if (err instanceof SessionError) throw err
        mail = { error: err.message }
      }
      setAfter({ round: r, next, late: late.rows.length, lateError: late.error, photos: photos.rows.length, mail })
    })

  // The schedule only: when a round that has not opened is due to (0036).
  // The public pages and the "voting opens" emails quote it. The round still
  // opens only when someone presses Open.
  const reschedule = (r) =>
    run(async () => {
      await q(admin.rpc('reschedule_round', { p_round_id: r.id, p_opens_at: fromLocalInput(closesAt) }))
      say(`${roundLabel(r.seq, size)} is now scheduled to open ${stamp(fromLocalInput(closesAt))}.`)
    })

  // After the start moved: one email to each owner approved so far, with the
  // new time (0038). Once per round; the sweep runs right away so most go now.
  const announce = (r) =>
    run(async () => {
      const owners = await q(admin.rpc('announce_schedule_change', { p_round_id: r.id }))
      let mail = null
      try {
        mail = await callAdmin('notify', {})
      } catch (err) {
        if (err instanceof SessionError) throw err
        mail = { error: err.message }
      }
      say(
        `Schedule update queued for ${owners} owner${owners === 1 ? '' : 's'}.${mail?.error ? ` Email sweep failed: ${mail.error}; the 15-minute sweep will send them.` : mail?.sent != null ? ` Sent now: ${mail.sent}; any left go with the next 15-minute sweep.` : ''}`,
      )
    })

  function startOpen(r) {
    // A bracket round's scheduled close is the minute the last round was closed
    // plus the round length (8:12 p.m., say). Offer the top of that hour: the
    // published deadlines are on the hour.
    const at = new Date(r.closes_at)
    if (r.kind === 'bracket') at.setMinutes(0, 0, 0)
    setClosesAt(toLocalInput(at.toISOString()))
    setAction({ kind: 'open', round: r })
  }

  const c = counts.data
  return (
    <div className="stack">
      <div className="panel-head">
        <h2>Rounds</h2>
      </div>
      <ErrorNote error={error || rounds.error} />
      <div className="stats">
        <Stat label="Contest status" value={contest.status.replace('_', ' ')} />
        <Stat label="Approved" value={c?.approved ?? '…'} sub={`bracket needs ${size}`} tone={c && c.approved < size ? 'warn' : undefined} />
        <Stat label="Pending review" value={c?.pending ?? '…'} tone={c?.pending ? 'warn' : 'good'} />
        <Stat label="Round length" value={`${contest.bracket_round_hours || 48}h`} sub="bracket rounds" />
      </div>

      {after && (
        <div className={`notice${after.late || after.photos ? ' error' : ''}`} role="status">
          <span>
            <strong>
              {roundLabel(after.round.seq, size)} closed{after.next ? '' : '. The contest is complete'}.
            </strong>
            Late payments: {after.lateError ? `could not check (${after.lateError})` : after.late === 0 ? '0 ✓' : `${after.late} — see Health`}. Rejected
            photos still public: {after.photos === 0 ? '0 ✓' : `${after.photos} — see Health`}.{' '}
            {after.mail?.error
              ? `Email sweep failed: ${after.mail.error}`
              : after.mail?.enabled === false
                ? `Email is off — ${after.mail.queued} notifications waiting.`
                : after.mail
                  ? `Emails sent: ${after.mail.sent}${after.mail.failed ? `, failed: ${after.mail.failed}` : ''}.`
                  : ''}
          </span>
        </div>
      )}

      {contest.status === 'draft' && (
        <div className="card">
          <h3>Open submissions</h3>
          <p className="small">
            Publishes the contest. Until entries open, the site shows a countdown and refuses entries, so run it the day of the
            announcement. It freezes the {contest.beneficiary_split_pct}% shelter split (publish it on the rules page first) and the
            draft-only switches: free daily vote, Last Chance, sprints. Needs at least one active vote pack.
          </p>
          {action?.kind === 'submissions' ? (
            <TypedConfirm word="OPEN" title="Open submissions" busy={busy} danger={false} onCancel={() => setAction(null)} onConfirm={openSubmissions}>
              <p>
                Entries open {new Date(contest.submissions_open_at) > new Date() ? stamp(contest.submissions_open_at) : 'immediately'} and close{' '}
                {stamp(contest.submissions_close_at)}.
              </p>
              <label className="field">
                <span className="label">The Open Round closes at (your local time)</span>
                <input type="datetime-local" value={closesAt} onChange={(e) => setClosesAt(e.target.value)} />
                <span className="hint">
                  Prefilled a week after entries close. It is published on the rules page{contest.last_chance_enabled ? '; with Last Chance on, leave a day for it before the Sweet 16' : ''}.
                </span>
              </label>
            </TypedConfirm>
          ) : (
            <button type="button" className="btn btn-primary" onClick={startSubmissions}>
              Open submissions…
            </button>
          )}
        </div>
      )}

      <div className="table-wrap" tabIndex={0} role="region" aria-label="Rounds">
        <table className="data wide">
          <thead>
            <tr>
              <th scope="col">Round</th>
              <th scope="col">Status</th>
              <th scope="col">Opens</th>
              <th scope="col">Closes</th>
              <th scope="col">Resolved</th>
              <th scope="col">
                <span className="sr-only">Actions</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {list.map((r) => {
              const overdue = r.status === 'open' && now >= finalizableAt(r)
              return (
                <tr key={r.id}>
                  <td>
                    <strong>{roundLabel(r.seq, size)}</strong>
                    <div className="small muted">round {r.seq}</div>
                  </td>
                  <td>
                    <span className={`pill ${r.status}`}>{r.status}</span>
                    {overdue && <div className="small bad">deadline passed: ready to finalize</div>}
                  </td>
                  <td>{stamp(r.opens_at)}</td>
                  <td>
                    {stamp(r.closes_at)}
                    {r.overtime_closes_at && <div className="small muted">Last Chance to {stamp(r.overtime_closes_at)}</div>}
                  </td>
                  <td>{stamp(r.resolved_at)}</td>
                  <td>
                    {r.id === nextPending?.id && !open && (
                      <button type="button" className="btn btn-primary btn-sm" onClick={() => startOpen(r)} disabled={busy}>
                        Open…
                      </button>
                    )}
                    {r.status === 'pending' && (
                      <button
                        type="button"
                        className="btn btn-sm"
                        style={{ marginLeft: 6 }}
                        onClick={() => {
                          setClosesAt(toLocalInput(r.opens_at))
                          setAction({ kind: 'move', round: r })
                        }}
                        disabled={busy}
                      >
                        Change start…
                      </button>
                    )}
                    {r.seq === 1 && r.status === 'pending' && contest.status === 'submissions_open' && !r.schedule_notice_at && (
                      <button
                        type="button"
                        className="btn btn-sm"
                        style={{ marginLeft: 6 }}
                        onClick={() => setAction({ kind: 'announce', round: r })}
                        disabled={busy}
                      >
                        Email owners about the new time…
                      </button>
                    )}
                    {r.schedule_notice_at && (
                      <div className="small muted" style={{ marginTop: 4 }}>
                        Owners emailed about the start {stamp(r.schedule_notice_at)}
                      </div>
                    )}
                    {r.id === open?.id && lastChanceDue(r) && (
                      <>
                        <button
                          type="button"
                          className="btn btn-primary btn-sm"
                          onClick={() => {
                            // A day after the Open Round's own close (Saturday
                            // 8 p.m. in 2026), unless that is under an hour away.
                            const dayLater = new Date(r.closes_at).getTime() + 24 * 3600 * 1000
                            setClosesAt(dayLater > Date.now() + 3600 * 1000 ? toLocalInput(new Date(dayLater).toISOString()) : '')
                            setAction({ kind: 'lastchance', round: r })
                          }}
                          disabled={busy || now < lastChanceFrom(r)}
                        >
                          Start Last Chance…
                        </button>
                        {now < lastChanceFrom(r) && (
                          <div className="small muted" style={{ marginTop: 4, maxWidth: 220 }}>
                            Can start from {stamp(new Date(lastChanceFrom(r)).toISOString())} so on-time payments can settle.
                          </div>
                        )}
                      </>
                    )}
                    {r.id === open?.id && !lastChanceDue(r) && (
                      <>
                        <button
                          type="button"
                          className="btn btn-danger btn-sm"
                          onClick={() => setAction({ kind: 'close', round: r })}
                          disabled={busy || now < finalizableAt(r)}
                        >
                          Close…
                        </button>
                        {now < finalizableAt(r) && (
                          <div className="small muted" style={{ marginTop: 4, maxWidth: 220 }}>
                            Results can be finalized from {stamp(finalizableAt(r))} so on-time payments can settle.
                          </div>
                        )}
                      </>
                    )}
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
      {!list.length && !rounds.loading && <p className="muted">No rounds yet. Opening submissions stages round 1, scheduled to start when submissions close.</p>}

      {contest.status !== 'draft' && <FinaleSetting key={`${contest.id}-${contest.finale_at}-${contest.finale_url}`} contest={contest} onSaved={reloadContest} />}

      {action?.kind === 'open' && (
        <TypedConfirm word="OPEN" title={`Open the ${roundLabel(action.round.seq, size)}`} busy={busy} danger={false} onCancel={() => setAction(null)} onConfirm={() => openRound(action.round)}>
          {action.round.seq === 1 && (
            <p>
              <strong>Opening round 1 closes submissions</strong> and sets the field. Every pending entry must be approved or rejected first
              {c?.pending ? ` (${c.pending} still pending)` : ''}, and at least {size} must be approved.
            </p>
          )}
          <p>Voting opens now. Totals start at zero.</p>
          <label className="field">
            <span className="label">Voting closes at (your local time)</span>
            <input type="datetime-local" value={closesAt} onChange={(e) => setClosesAt(e.target.value)} />
            <span className="hint">Prefilled from the schedule. Must be at least an hour from now.</span>
          </label>
        </TypedConfirm>
      )}

      {action?.kind === 'move' && (
        <div className="card">
          <h3>When the {roundLabel(action.round.seq, size)} opens</h3>
          <p className="small">
            The scheduled start, as the rules page, the countdowns and the &ldquo;voting opens&rdquo; emails quote it. Changing it opens
            nothing: the round opens when you press Open.
          </p>
          <label className="field">
            <span className="label">Opens at (your local time)</span>
            <input type="datetime-local" value={closesAt} onChange={(e) => setClosesAt(e.target.value)} />
            <span className="hint">
              {action.round.seq === 1 ? `Not before entries close (${stamp(contest.submissions_close_at)}). ` : ''}At least a day before it closes (
              {stamp(action.round.closes_at)}).
            </span>
          </label>
          <div className="tool-row">
            <button type="button" className="btn btn-primary" onClick={() => reschedule(action.round)} disabled={busy || !closesAt}>
              Save the start
            </button>
            <button type="button" className="btn" onClick={() => setAction(null)} disabled={busy}>
              Cancel
            </button>
          </div>
        </div>
      )}

      {action?.kind === 'announce' && (
        <TypedConfirm word="SEND" title="Email owners about the new time" busy={busy} danger={false} onCancel={() => setAction(null)} onConfirm={() => announce(action.round)}>
          <p>
            Sends one email to each owner approved so far: voting opens <strong>{stamp(action.round.opens_at)}</strong>, and an earlier email or
            page may have shown a different time. Owners approved later already see the new time.
          </p>
          <p className="small muted">Check the start above is right first. It can be sent only once for this round.</p>
        </TypedConfirm>
      )}

      {action?.kind === 'lastchance' && (
        <TypedConfirm word="START" title="Start Last Chance" busy={busy} danger={false} onCancel={() => setAction(null)} onConfirm={() => startLastChance(action.round)}>
          <p>
            The top {size - 1} are in, in their order now. Places {size} to {size + 4} keep voting, and only they can get votes; the most
            Open Round votes when Last Chance ends takes seed {size}. The standings are snapshotted now and cannot be changed.
          </p>
          <label className="field">
            <span className="label">Last Chance closes at (your local time)</span>
            <input type="datetime-local" value={closesAt} onChange={(e) => setClosesAt(e.target.value)} />
            <span className="hint">Prefilled a day after the Open Round closed; that time is in the published schedule. Leave empty for 24 hours from now. At least an hour away.</span>
          </label>
          <p className="small muted">The pool&rsquo;s owners get their Last Chance email straight away.</p>
        </TypedConfirm>
      )}

      {action?.kind === 'close' && (
        <TypedConfirm word="CLOSE" title={`Close the ${roundLabel(action.round.seq, size)}`} busy={busy} onCancel={() => setAction(null)} onConfirm={() => closeRound(action.round)}>
          <p>
            This counts the votes, decides {action.round.seq === 1 ? `the top ${size} and their seeds` : 'every matchup'}, and builds the next round
            in one step. <strong>It cannot be undone.</strong>
          </p>
          <p className="small muted">Afterward this page checks for late payments and unpurged photos, and sends the round emails.</p>
        </TypedConfirm>
      )}
    </div>
  )
}
