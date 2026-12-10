import { describe, expect, it } from 'vitest'
import { advancing } from '../src/lib/rank.js'

const byId = new Map([
  ['a', { id: 'a', pet_name: 'Ziggy', seed: 1 }],
  ['b', { id: 'b', pet_name: 'Gus', seed: 16 }],
])
const t = (a, b) => new Map([['a', { votes: a }], ['b', { votes: b }]])
const m = { id: 'm1', round_id: 'r', entry_a_id: 'a', entry_b_id: 'b', seed_a: 1, seed_b: 16, winner_entry_id: null }

describe('advancing', () => {
  it('is nothing without a matchup or before any vote', () => {
    expect(advancing(null, null, byId)).toBe(null)
    expect(advancing(m, new Map(), byId)).toBe(null)
  })
  it('is the pet in front while the matchup is open', () => {
    const out = advancing(m, t(3, 9), byId)
    expect(out.entry.id).toBe('b')
    expect(out.through).toBe(false)
  })
  it('gives a tie to the better seed, as the buzzer would', () => {
    expect(advancing(m, t(5, 5), byId).entry.id).toBe('a')
  })
  it('is the winner once decided, whatever the counts say', () => {
    const out = advancing({ ...m, winner_entry_id: 'a' }, t(1, 9), byId)
    expect(out.entry.id).toBe('a')
    expect(out.through).toBe(true)
  })
  it('is nothing when the pet is no longer in the field', () => {
    expect(advancing({ ...m, winner_entry_id: 'gone' }, new Map(), byId)).toBe(null)
  })
})
