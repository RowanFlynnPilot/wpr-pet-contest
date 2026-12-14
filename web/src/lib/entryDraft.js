import { EMPTY_ENTRY } from './entryForm.js'

// What a reader has typed into the entry form, kept in this browser so a
// reload, or a phone that drops the page while they hunt for a photo, does
// not cost them the form. Per contest, for three days, gone once the entry
// is sent. Never the photo (too big, and re-picking is one tap), never the
// release box (agreeing is a fresh act every time: rights_accepted_at is a
// legal artifact), the newsletter box or the honeypot.
const KEY = 'wpr-entry-draft'
const KEEP = 3 * 24 * 3600e3
const SKIP = new Set(['rights', 'newsletter', 'website'])
const FIELDS = Object.keys(EMPTY_ENTRY).filter((k) => !SKIP.has(k))

const hasText = (fields) => FIELDS.some((k) => String(fields[k] || '').trim())

// The saved fields for this contest, or null.
export function loadDraft(contestId, now = Date.now()) {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) || 'null')
    if (!saved || saved.contest !== contestId || !(now - saved.at < KEEP)) return null
    const fields = {}
    for (const k of FIELDS) if (typeof saved.fields?.[k] === 'string') fields[k] = saved.fields[k]
    return hasText(fields) ? fields : null
  } catch {
    return null
  }
}

export function saveDraft(contestId, v, now = Date.now()) {
  try {
    const fields = {}
    for (const k of FIELDS) fields[k] = String(v[k] || '')
    if (!hasText(fields)) return localStorage.removeItem(KEY)
    localStorage.setItem(KEY, JSON.stringify({ contest: contestId, at: now, fields }))
  } catch {
    // Private mode, or storage blocked inside a frame: the form works as before.
  }
}

export function clearDraft() {
  try {
    localStorage.removeItem(KEY)
  } catch {
    // Nothing was saved.
  }
}
