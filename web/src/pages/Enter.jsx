import { useEffect, useMemo, useRef, useState } from 'react'
import { NEWSROOM } from '../config.js'
import { useContest } from '../components/ContestContext.jsx'
import Countdown from '../components/Countdown.jsx'
import EntriesCalendar from '../components/EntriesCalendar.jsx'
import { Calendar as CalendarIcon, Camera, Check, LinkIcon, Share } from '../components/Icons.jsx'
import { submitEntry } from '../lib/api.js'
import { track } from '../lib/analytics.js'
import { deadlineIcs, icsHref } from '../lib/calendar.js'
import { PUBLIC_URL } from '../lib/env.js'
import { entryShareLine } from '../lib/share.js'
import PetAbout, { hasAbout } from '../components/PetAbout.jsx'
import { apDate, apDateTime, period } from '../lib/format.js'
import { useDocumentTitle } from '../lib/hooks.js'
import { MAX_BYTES, photoType, prepareUpload } from '../lib/image.js'
import { OTHER_TOWN, TOWNS } from '../lib/towns.js'
import { EMPTY_ENTRY as EMPTY, LIMITS, PROFILE_FIELDS, validateEntry } from '../lib/entryForm.js'
import { clearDraft, loadDraft, saveDraft } from '../lib/entryDraft.js'
import { suggestEmail } from '../lib/emailTypo.js'
import PhotoTips from '../components/PhotoTips.jsx'

// Exactly this, and never HEIC: when `accept` leaves HEIC out, iOS converts
// the photo to JPEG as it is picked. That is what makes iPhone entries work.
const ACCEPT = 'image/jpeg,image/png,image/webp'

const ORDER = ['photo', 'pet_name', 'species', 'town', 'caption', ...PROFILE_FIELDS, 'owner_name', 'owner_email', 'rights']

function PhotoField({ photo, preparing, onPick, error }) {
  const [drag, setDrag] = useState(false)
  const preview = useMemo(() => (photo ? URL.createObjectURL(photo) : null), [photo])
  useEffect(() => () => preview && URL.revokeObjectURL(preview), [preview])

  return (
    <div className="field" id="field-photo">
      <span className="label" id="photo-label">
        Your best photo
      </span>
      {photo && preview ? (
        <div className="preview">
          <img src={preview} alt="Your photo, ready to upload" />
          <div>
            <strong style={{ display: 'block' }}>Looking good.</strong>
            <span className="small muted">{(photo.size / 1024 / 1024).toFixed(1)} MB, ready to upload.</span>
            <label className="btn btn-quiet btn-sm" style={{ marginTop: 10, position: 'relative', overflow: 'hidden' }}>
              Choose a different photo
              <input
                type="file"
                accept={ACCEPT}
                onChange={(e) => onPick(e.target.files?.[0])}
                style={{ position: 'absolute', inset: 0, opacity: 0, cursor: 'pointer' }}
              />
            </label>
          </div>
        </div>
      ) : (
        <div
          className={`dropzone${drag ? ' drag' : ''}`}
          onDragOver={(e) => {
            e.preventDefault()
            setDrag(true)
          }}
          onDragLeave={() => setDrag(false)}
          onDrop={(e) => {
            e.preventDefault()
            setDrag(false)
            onPick(e.dataTransfer.files?.[0])
          }}
        >
          <Camera size={34} />
          <span className="big">{preparing ? 'Getting your photo ready…' : 'Tap to add a photo'}</span>
          <span className="small muted">JPEG, PNG or WebP, up to 10 MB. Straight from your phone is fine.</span>
          <input
            type="file"
            accept={ACCEPT}
            aria-labelledby="photo-label"
            aria-invalid={error ? 'true' : undefined}
            aria-describedby={error ? 'photo-error' : undefined}
            onChange={(e) => onPick(e.target.files?.[0])}
          />
        </div>
      )}
      {error && (
        <span className="error-text" id="photo-error">
          {error}
        </span>
      )}
    </div>
  )
}

function TextField({ id, label, value, onChange, error, hint, optional, max, note, ...rest }) {
  const describedBy = [hint && `${id}-hint`, error && `${id}-error`].filter(Boolean).join(' ') || undefined
  return (
    <div className="field" id={`field-${id}`}>
      <label htmlFor={id}>
        {label} {optional && <span className="opt">(optional)</span>}
      </label>
      {hint && (
        <span className="hint" id={`${id}-hint`}>
          {hint}
        </span>
      )}
      <input id={id} type="text" value={value} onChange={(e) => onChange(e.target.value)} aria-invalid={error ? 'true' : undefined} aria-describedby={describedBy} maxLength={max} {...rest} />
      {error && (
        <span className="error-text" id={`${id}-error`}>
          {error}
        </span>
      )}
      {note}
    </div>
  )
}

function Closed({ c }) {
  const { phase, contest } = c
  // The announcement's two weeks: when, what to have ready, and a reminder.
  if (phase === 'coming') {
    return (
      <div className="enter-layout">
        <div className="card">
          <h1 style={{ fontSize: 32 }}>Entries open {apDate(contest.submissions_open_at)}</h1>
          <p style={{ marginTop: 10 }}>{period(`It’s free and takes a few minutes on a phone. Entries close ${apDateTime(contest.submissions_close_at)}`)}</p>
          <Countdown to={contest.submissions_open_at} label="Entries open in" />
          <div className="hero-actions">
            <EntriesCalendar contest={contest} where="enter" className="btn btn-primary" />
          </div>
          <h2 style={{ fontSize: 21, margin: '24px 0 8px' }}>What you&rsquo;ll need</h2>
          <ul className="tips">
            <li>One photo of your pet that you took or have permission to use. Straight from an iPhone or Android is fine.</li>
            <li>Your pet&rsquo;s name and your town.</li>
            <li>Your name and email, for the editor. Neither is published.</li>
          </ul>
          <p className="small" style={{ margin: '12px 0 0' }}>
            One pet per entry. {NEWSROOM.name} staff, their immediate families and their households can&rsquo;t enter. <a href="#/rules">Official rules</a>
          </p>
        </div>
        <aside className="enter-aside" aria-label="Tips">
          <PhotoTips />
        </aside>
      </div>
    )
  }
  return (
    <div className="card" style={{ maxWidth: 640 }}>
      <h1 style={{ fontSize: 32 }}>Entries are closed{contest ? ` for ${contest.year}` : ''}</h1>
      <p style={{ marginTop: 10 }}>
        {contest ? period(`Entries closed ${apDateTime(contest.submissions_close_at)}`) : ''} Thank you to everyone who entered.{' '}
        {phase === 'voting' ? 'Voting is on now.' : phase === 'complete' ? 'See how it turned out.' : 'Voting opens soon.'}
      </p>
      <div className="hero-actions">
        <a className="btn btn-primary" href={phase === 'complete' ? '#/results' : '#/gallery'}>
          {phase === 'complete' ? 'See the results' : phase === 'voting' ? 'Vote now' : 'Meet the entrants'}
        </a>
      </div>
    </div>
  )
}

// The moment after entering: the photo they just sent, in a frame, a line
// they can post today (there is no page to link until an editor approves
// the entry, so it points at the front door), and a calendar note for the
// day voting opens.
function Success({ petName, photo, contest, votingAt, onAnother }) {
  const ref = useRef(null)
  useEffect(() => {
    ref.current?.focus()
  }, [])
  const preview = useMemo(() => (photo ? URL.createObjectURL(photo) : null), [photo])
  useEffect(() => () => preview && URL.revokeObjectURL(preview), [preview])
  const opensAt = votingAt || null
  const contestName = contest?.name || `Cutest Pet in ${NEWSROOM.region}`
  const line = entryShareLine({ petName, contestName, opensAt, url: PUBLIC_URL })
  const [copied, setCopied] = useState(false)
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(line)
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
      track('Entry Line Copied')
    } catch {
      // The line is selectable text; nothing else to do.
    }
  }
  const canShare = typeof navigator !== 'undefined' && typeof navigator.share === 'function'
  const share = () =>
    navigator
      .share({ text: line })
      .then(() => track('Entry Line Shared'))
      .catch(() => {})
  const ics = opensAt
    ? deadlineIcs({
        uid: `voting-opens-${contest.id}`,
        title: `Voting opens: ${contestName}`,
        closesAt: opensAt,
        url: PUBLIC_URL,
        description: `Entries are in. Vote for ${petName} from the first hour; totals reset every round.`,
      })
    : null
  return (
    <div className="card success-burst youre-in" tabIndex={-1} ref={ref} role="status">
      {preview ? (
        <figure className="youre-in-photo">
          <img src={preview} alt="" />
          <figcaption>{petName}</figcaption>
        </figure>
      ) : (
        <div className="mark">
          <Check size={38} />
        </div>
      )}
      <h1 style={{ fontSize: 'clamp(28px, 6vw, 40px)' }}>{petName} is entered!</h1>
      <p>
        An editor looks at every entry before it goes live, usually within a day. Once {petName} is approved you&rsquo;ll find them in the
        gallery{opensAt ? `, and voting starts ${apDateTime(opensAt)}` : ''}.
      </p>
      <div className="youre-in-line">
        <div className="share-title">Tell people now</div>
        <p className="youre-in-text">{line}</p>
        <div className="share-buttons">
          {canShare && (
            <button type="button" className="share-btn primary" onClick={share}>
              <Share size={16} /> Share
            </button>
          )}
          <button type="button" className="share-btn" onClick={copy}>
            <LinkIcon size={16} /> {copied ? 'Copied' : 'Copy the line'}
          </button>
          {ics && (
            <a className="share-btn" href={icsHref(ics)} download={`voting-opens-${petName}.ics`} onClick={() => track('Calendar', { pet: petName, kind: 'opens' })}>
              <CalendarIcon size={16} /> Remind me when voting opens
            </a>
          )}
        </div>
      </div>
      <div className="hero-actions" style={{ justifyContent: 'center' }}>
        {onAnother && (
          <button type="button" className="btn btn-primary" onClick={onAnother}>
            Enter another pet
          </button>
        )}
        <a className={`btn ${onAnother ? 'btn-ghost' : 'btn-primary'}`} href="#/gallery">
          See the entrants
        </a>
      </div>
    </div>
  )
}

// Round 1's scheduled start (staff can move it, 0036), or when entries close.
const votingOpensAt = (c) => c.nextRound?.opens_at || c.contest?.submissions_close_at || null

// The form mounts once the contest is known, so it can open with whatever
// this browser kept for that contest (lib/entryDraft.js).
export default function Enter({ route }) {
  const c = useContest()
  if (c.loading) return <div className="wrap section" aria-busy="true" />
  return <EnterForm key={c.contest?.id || 'none'} c={c} route={route} />
}

function EnterForm({ c, route }) {
  // A late-entry pass (0039): a link staff send one person, good while the
  // Open Round runs and before Last Chance. The server decides whether it is
  // still valid; this only opens the form for it.
  const latePass = route?.params?.pass || ''
  const late = Boolean(latePass) && c.phase === 'voting' && c.round?.seq === 1 && !c.overtime
  // What was typed is kept in this browser, so a reload or a phone that
  // drops the page mid-photo does not empty the form.
  const contestId = c.contest?.id || null
  const [kept] = useState(() => (contestId ? loadDraft(contestId) : null))
  const [v, setV] = useState(() => (kept ? { ...EMPTY, ...kept } : EMPTY))
  const [restored, setRestored] = useState(Boolean(kept))
  const [photo, setPhoto] = useState(null)
  const [thumb, setThumb] = useState(null)
  const [preparing, setPreparing] = useState(false)
  const [errors, setErrors] = useState({})
  const [serverError, setServerError] = useState(null)
  const [busy, setBusy] = useState(false)
  const [done, setDone] = useState(null)
  useDocumentTitle(`Enter your pet — ${NEWSROOM.name}`)

  const set = (key) => (value) => setV((prev) => ({ ...prev, [key]: value }))

  useEffect(() => {
    if (!contestId || done) return undefined
    const t = setTimeout(() => saveDraft(contestId, v), 400)
    return () => clearTimeout(t)
  }, [contestId, v, done])
  function startOver() {
    clearDraft()
    setV(EMPTY)
    setErrors({})
    setRestored(false)
  }

  // "Did you mean gmail.com?" (lib/emailTypo.js), asked once the reader
  // leaves the field. A suggestion only: the address is theirs to keep.
  const [emailTip, setEmailTip] = useState(null)
  const setEmail = (value) => {
    setEmailTip(null)
    set('owner_email')(value)
  }

  async function pick(file) {
    if (!file) return
    setServerError(null)
    // Read from the bytes: some phones send a photo with no type at all.
    if (!(await photoType(file))) {
      setErrors((e) => ({
        ...e,
        photo: 'That file type won’t display on the web. Please choose a JPEG, PNG or WebP photo. On an iPhone, pick it from your Photos library.',
      }))
      return
    }
    setPreparing(true)
    const { photo: ready, thumb: small } = await prepareUpload(file)
    setPreparing(false)
    if (ready.size > MAX_BYTES) {
      setErrors((e) => ({ ...e, photo: 'That photo is larger than 10 MB. Please choose a smaller one.' }))
      return
    }
    setErrors((e) => ({ ...e, photo: undefined }))
    setPhoto(ready)
    setThumb(small)
  }

  async function submit(e) {
    e.preventDefault()
    if (busy) return
    setServerError(null)
    const found = validateEntry(v, photo)
    setErrors(found)
    const firstBad = ORDER.find((k) => found[k])
    if (firstBad) {
      const el = document.querySelector(`#field-${firstBad} input, #field-${firstBad} select, #field-${firstBad} textarea`)
      el?.focus()
      return
    }
    const form = new FormData()
    form.append('photo', photo, photo.name || 'photo.jpg')
    if (thumb) form.append('thumb', thumb, thumb.name || 'photo.thumb.jpg')
    form.append('pet_name', v.pet_name.trim())
    form.append('species', v.species)
    form.append('owner_name', v.owner_name.trim())
    form.append('owner_email', v.owner_email.trim())
    form.append('town', v.town === OTHER_TOWN ? v.town_other.trim() : v.town)
    if (v.caption.trim()) form.append('caption', v.caption.trim())
    for (const key of PROFILE_FIELDS) if (v[key].trim()) form.append(key, v[key].trim())
    form.append('rights_accepted', 'true')
    if (v.newsletter) form.append('newsletter_opt_in', 'true')
    form.append('website', v.website)
    if (late) form.append('late_pass', latePass)

    setBusy(true)
    try {
      await submitEntry(form)
      clearDraft()
      setRestored(false)
      track('Entry Submitted', { species: v.species })
      setDone(v.pet_name.trim())
      window.scrollTo(0, 0)
    } catch (err) {
      setServerError(err.status >= 500 ? 'Something went wrong on our end. Your entry was not saved. Please try again in a minute.' : err.message)
    } finally {
      setBusy(false)
    }
  }

  if (c.phase !== 'submissions' && !late) {
    return (
      <div className="wrap section">
        <Closed c={c} />
      </div>
    )
  }

  if (done) {
    return (
      <div className="wrap-narrow section">
        <Success
          petName={done}
          photo={photo}
          contest={c.contest}
          votingAt={late ? null : votingOpensAt(c)}
          // A late-entry link is spent on its one entry.
          onAnother={late ? null : () => {
            setDone(null)
            setV((prev) => ({ ...EMPTY, owner_name: prev.owner_name, owner_email: prev.owner_email }))
            setPhoto(null)
            setThumb(null)
          }}
        />
      </div>
    )
  }

  const draftAbout = {
    pet_name: v.pet_name.trim() || 'your pet',
    caption: v.caption.trim(),
    profile_nickname: v.profile_nickname.trim(),
    profile_favorite: v.profile_favorite.trim(),
    profile_trick: v.profile_trick.trim(),
  }
  const errorCount = Object.values(errors).filter(Boolean).length

  return (
    <div className="wrap">
      <div className="enter-layout">
        <form onSubmit={submit} noValidate aria-labelledby="enter-title">
          <h1 id="enter-title" style={{ fontSize: 'clamp(32px, 6vw, 48px)' }}>
            Enter your pet
          </h1>
          {late ? (
            <p className="notice" role="note" style={{ marginBottom: 12 }}>
              <span>
                <strong>Late entry, approved by {NEWSROOM.name}.</strong> This link works once.{' '}
                {period(`Once an editor approves your entry, your pet joins the Open Round, which is open now${c.round?.closes_at ? ` until ${apDateTime(c.round.closes_at)}` : ''}`)}
              </span>
            </p>
          ) : (
            <p className="section-count">Free to enter · closes {apDate(c.contest.submissions_close_at)}</p>
          )}
          <p className="dek" style={{ marginBottom: 20 }}>
            One great photo and a few details. An editor reviews every entry before it goes live.
          </p>

          {errorCount > 0 && (
            <div className="notice error" role="alert" style={{ marginBottom: 16 }}>
              <span>
                <strong>A few things need fixing.</strong> Check the {errorCount === 1 ? 'field' : `${errorCount} fields`} marked below.
              </span>
            </div>
          )}

          {restored && (
            <div className="notice draft-kept" role="status" style={{ marginBottom: 16 }}>
              <span>
                <strong>We kept what you typed.</strong> Add your photo{photo ? '' : ' again'} and agree to the release to finish.{' '}
                <button type="button" className="link-btn" onClick={startOver}>
                  Start over
                </button>
              </span>
            </div>
          )}

          <PhotoField photo={photo} preparing={preparing} onPick={pick} error={errors.photo} />

          <TextField id="pet_name" label="Pet’s name" value={v.pet_name} onChange={set('pet_name')} error={errors.pet_name} max={LIMITS.pet_name} autoComplete="off" />

          <fieldset className="field" id="field-species" style={{ border: 0, padding: 0, margin: '0 0 16px' }} aria-describedby={errors.species ? 'species-error' : undefined}>
            <legend className="label" style={{ marginBottom: 6 }}>
              Dog, cat or other?
            </legend>
            <div className="chips">
              {[
                ['dog', 'Dog'],
                ['cat', 'Cat'],
                ['other', 'Other'],
              ].map(([val, text]) => (
                <label key={val} className={`chip${v.species === val ? ' is-on' : ''}`}>
                  <input
                    type="radio"
                    name="species"
                    value={val}
                    checked={v.species === val}
                    onChange={() => set('species')(val)}
                    style={{ position: 'absolute', opacity: 0, width: 1, height: 1 }}
                  />
                  {text}
                </label>
              ))}
            </div>
            {errors.species && (
              <span className="error-text" id="species-error">
                {errors.species}
              </span>
            )}
          </fieldset>

          <div className="field" id="field-town">
            <label htmlFor="town">Your town</label>
            <select id="town" value={v.town} onChange={(e) => set('town')(e.target.value)} aria-invalid={errors.town && v.town !== OTHER_TOWN ? 'true' : undefined} aria-describedby={errors.town ? 'town-error' : undefined}>
              <option value="">Choose…</option>
              {TOWNS.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
              <option value={OTHER_TOWN}>Somewhere else…</option>
            </select>
            {v.town === OTHER_TOWN && (
              <input
                type="text"
                aria-label="Your town"
                placeholder="Type your town"
                value={v.town_other}
                onChange={(e) => set('town_other')(e.target.value)}
                maxLength={LIMITS.town}
                aria-invalid={errors.town ? 'true' : undefined}
                autoComplete="address-level2"
              />
            )}
            {errors.town && (
              <span className="error-text" id="town-error">
                {errors.town}
              </span>
            )}
          </div>

          <div className="field" id="field-caption">
            <label htmlFor="caption">
              Why is your pet the cutest? <span className="opt">(optional)</span>
            </label>
            <textarea
              id="caption"
              value={v.caption}
              onChange={(e) => set('caption')(e.target.value)}
              maxLength={LIMITS.caption}
              rows={3}
              aria-describedby="caption-count"
              aria-invalid={errors.caption ? 'true' : undefined}
            />
            <span className="counter" id="caption-count">
              {v.caption.length}/{LIMITS.caption}
            </span>
            {errors.caption && <span className="error-text">{errors.caption}</span>}
          </div>

          <fieldset className="profile-fields">
            <legend className="label">
              Get to know your pet <span className="opt">(optional)</span>
            </legend>
            <p className="hint">Shown on your pet&rsquo;s page, under the photo. Answer any, all or none.</p>
            <TextField id="profile_nickname" label="Also answers to" placeholder="Biscuit, Biscuit Boy, Sir Biscuit" value={v.profile_nickname} onChange={set('profile_nickname')} error={errors.profile_nickname} max={LIMITS.profile_nickname} autoComplete="off" />
            <TextField id="profile_favorite" label="Favorite thing" placeholder="the squeaky hedgehog" value={v.profile_favorite} onChange={set('profile_favorite')} error={errors.profile_favorite} max={LIMITS.profile_favorite} autoComplete="off" autoCapitalize="none" />
            <TextField id="profile_trick" label="Best trick or quirk" placeholder="Sneezes when excited" value={v.profile_trick} onChange={set('profile_trick')} error={errors.profile_trick} max={LIMITS.profile_trick} autoComplete="off" />
          </fieldset>

          {/* What readers will see under the photo, as it is typed. */}
          {hasAbout(draftAbout) && (
            <div className="about-preview" aria-live="polite">
              <span className="about-preview-label">On {v.pet_name.trim() ? `${v.pet_name.trim()}’s` : "your pet’s"} page</span>
              <span className="about-preview-name">{v.pet_name.trim() || 'Your pet'}</span>
              <PetAbout entry={draftAbout} />
            </div>
          )}

          <div className="row-2">
            <TextField id="owner_name" label="Your name" hint="Never published." value={v.owner_name} onChange={set('owner_name')} error={errors.owner_name} max={LIMITS.owner_name} autoComplete="name" />
            <TextField
              id="owner_email"
              label="Your email"
              hint="Only for contest updates about your pet."
              value={v.owner_email}
              onChange={setEmail}
              onBlur={() => setEmailTip(suggestEmail(v.owner_email))}
              note={
                // Always in the page, so a screen reader hears the question arrive.
                <span className="email-tip" role="status">
                  {emailTip && (
                    <>
                      Did you mean <strong>{emailTip}</strong>?{' '}
                      <button type="button" className="link-btn" onClick={() => setEmail(emailTip)}>
                        Yes, fix it
                      </button>
                    </>
                  )}
                </span>
              }
              error={errors.owner_email}
              type="email"
              inputMode="email"
              autoComplete="email"
              autoCapitalize="none"
              spellCheck={false}
              name="email"
            />
          </div>

          <div className="honeypot" aria-hidden="true">
            <label htmlFor="hp-field">Leave this field empty</label>
            <input
              id="hp-field"
              type="text"
              tabIndex={-1}
              autoComplete="off"
              data-1p-ignore="true"
              data-lpignore="true"
              data-bwignore="true"
              data-form-type="other"
              value={v.website}
              onChange={(e) => set('website')(e.target.value)}
            />
          </div>

          <label className="check" style={{ marginBottom: 12 }}>
            <input type="checkbox" checked={v.newsletter} onChange={(e) => set('newsletter')(e.target.checked)} />
            <span>Send me {NEWSROOM.name}&rsquo;s free daily newsletter.</span>
          </label>

          <div className="field" id="field-rights">
            <label className="check">
              <input
                type="checkbox"
                checked={v.rights}
                onChange={(e) => set('rights')(e.target.checked)}
                aria-describedby="release-text"
                aria-invalid={errors.rights ? 'true' : undefined}
              />
              <span>
                <strong>I agree to the photo release below.</strong>
              </span>
            </label>
            <div className="release" id="release-text">
              <p>By entering, I confirm that:</p>
              <p>1. I took this photo or have the right to share it, and the pet in it lives with me or is in my care.</p>
              <p>
                2. {NEWSROOM.name} may publish the photo, my pet&rsquo;s name, my town and my caption in print, online and on social
                media to promote this contest, now and in future contest coverage, without payment to me.
              </p>
              <p>3. I am 18 or older.</p>
              <p>4. I don&rsquo;t work for {NEWSROOM.name}, and no one in my immediate family or household does.</p>
              <p>My name and email address are never published.</p>
            </div>
            {errors.rights && <span className="error-text">{errors.rights}</span>}
          </div>

          {serverError && (
            <div className="notice error" role="alert" style={{ marginBottom: 14 }}>
              <span>
                <strong>Your entry didn&rsquo;t go through.</strong> {serverError}
              </span>
            </div>
          )}

          <button type="submit" className="btn btn-primary btn-lg btn-block" disabled={busy || preparing}>
            {busy ? 'Uploading your photo…' : 'Enter my pet'}
          </button>
          <p className="fine">
            Entering is free. By entering you agree to the <a href="#/rules">official rules</a>.
          </p>
        </form>

        <aside className="enter-aside" aria-label="Tips">
          <PhotoTips />
          <div className="card plain">
            <h2 style={{ fontSize: 19, marginBottom: 6 }}>What happens next</h2>
            <p className="small" style={{ margin: 0 }}>
              An editor reviews your entry, usually within a day. Once approved, your pet appears in the gallery with a page you can share.{' '}
              {late
                ? period(`Voting is open now${c.round?.closes_at ? ` and runs until ${apDateTime(c.round.closes_at)}` : ''}`)
                : period(`Voting opens ${apDateTime(votingOpensAt(c))}`)}
            </p>
          </div>
          {!late && <Countdown to={c.contest.submissions_close_at} label="Entries close in" />}
        </aside>
      </div>
    </div>
  )
}
