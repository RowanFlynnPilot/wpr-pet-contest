import { beforeEach, describe, expect, it } from 'vitest'
import { clearDraft, loadDraft, saveDraft } from '../src/lib/entryDraft.js'
import { EMPTY_ENTRY } from '../src/lib/entryForm.js'

const store = new Map()
globalThis.localStorage = {
  getItem: (k) => (store.has(k) ? store.get(k) : null),
  setItem: (k, v) => store.set(k, String(v)),
  removeItem: (k) => store.delete(k),
}

const typed = { ...EMPTY_ENTRY, pet_name: 'Biscuit', owner_email: 'pat@example.com', rights: true, newsletter: true, website: 'bot' }

describe('the entry form draft', () => {
  beforeEach(() => store.clear())

  it('gives back what was typed, for the same contest', () => {
    saveDraft('c1', typed, 1000)
    expect(loadDraft('c1', 2000)).toMatchObject({ pet_name: 'Biscuit', owner_email: 'pat@example.com' })
    expect(loadDraft('c2', 2000)).toBeNull()
  })

  it('never keeps the release box, the newsletter box or the honeypot', () => {
    saveDraft('c1', typed, 1000)
    const back = loadDraft('c1', 2000)
    expect(back).not.toHaveProperty('rights')
    expect(back).not.toHaveProperty('newsletter')
    expect(back).not.toHaveProperty('website')
    expect(store.get('wpr-entry-draft')).not.toContain('bot')
  })

  it('forgets after three days, and when cleared', () => {
    saveDraft('c1', typed, 0)
    expect(loadDraft('c1', 3 * 24 * 3600e3 - 1)).not.toBeNull()
    expect(loadDraft('c1', 3 * 24 * 3600e3)).toBeNull()
    saveDraft('c1', typed, 0)
    clearDraft()
    expect(loadDraft('c1', 1)).toBeNull()
  })

  it('keeps nothing for an empty form, and survives junk in storage', () => {
    saveDraft('c1', EMPTY_ENTRY, 0)
    expect(store.size).toBe(0)
    store.set('wpr-entry-draft', '{not json')
    expect(loadDraft('c1', 1)).toBeNull()
    store.set('wpr-entry-draft', JSON.stringify({ contest: 'c1', at: 0, fields: { pet_name: 7, town: 'Wausau' } }))
    expect(loadDraft('c1', 1)).toEqual({ town: 'Wausau' })
  })
})
