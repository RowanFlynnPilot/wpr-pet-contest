import { afterEach, describe, expect, it, vi } from 'vitest'
import { HANDOFF_KEY, handOff, handoffId } from '../src/lib/adoptHandoff.js'

afterEach(() => vi.unstubAllGlobals())

describe('the adopt tool hand-off', () => {
  it('takes only an Adopt-a-Pet listing id', () => {
    expect(handoffId({ id: 'aap-45727911' })).toBe('aap-45727911')
    expect(handoffId({ id: 'aap-1; drop' })).toBeNull()
    expect(handoffId({ id: null })).toBeNull()
    expect(handoffId(null)).toBeNull()
  })

  it('leaves the id and the time for the tool, and nothing else', () => {
    const store = new Map()
    vi.stubGlobal('localStorage', { setItem: (k, v) => store.set(k, v) })
    expect(handOff({ id: 'aap-45727911', name: 'Verdi' }, 1000)).toBe(true)
    expect(JSON.parse(store.get(HANDOFF_KEY))).toEqual({ id: 'aap-45727911', at: 1000 })
  })

  it('does nothing for a pet with no listing, and survives blocked storage', () => {
    const setItem = vi.fn(() => {
      throw new Error('blocked')
    })
    vi.stubGlobal('localStorage', { setItem })
    expect(handOff({ id: null })).toBe(false)
    expect(setItem).not.toHaveBeenCalled()
    expect(handOff({ id: 'aap-1' })).toBe(true)
  })
})
