import { describe, expect, it } from 'vitest'
import { matchupStanding, tabLine, voteEffect } from '../src/lib/rank.js'

const byId = new Map([
  ['a', { id: 'a', pet_name: 'Luna', seed: 2 }],
  ['b', { id: 'b', pet_name: 'Biscuit', seed: 15 }],
])
const m = { id: 'm', round_id: 'r', entry_a_id: 'a', entry_b_id: 'b', winner_entry_id: null }
const t = (a, b) => new Map([['a', { votes: a }], ['b', { votes: b }]])

describe('voteEffect', () => {
  it('says so when the pack took the lead', () => {
    expect(voteEffect(m, t(118, 136), byId, 'b', 25)).toEqual({ kind: 'took', text: 'Your votes put Biscuit in front of Luna, by 18 votes.' })
  })
  it('gives the lead when it was already in front', () => {
    expect(voteEffect(m, t(143, 111), byId, 'a', 25).text).toBe('Luna now leads Biscuit by 32 votes.')
  })
  it('gives the gap and what it takes when still behind', () => {
    expect(voteEffect(m, t(118, 116), byId, 'b', 5)).toEqual({ kind: 'trails', text: 'Biscuit is 2 votes behind Luna. 3 more votes would take the lead.' })
    expect(voteEffect(m, t(118, 117), byId, 'b', 5).text).toBe('Biscuit is 1 vote behind Luna. 2 more votes would take the lead.')
  })
  it('knows a tie goes to the better seed', () => {
    expect(voteEffect(m, t(120, 120), byId, 'a', 5)).toEqual({ kind: 'took', text: 'Your votes pulled Luna level with Biscuit, and a tie goes to Luna, the better seed.' })
    expect(voteEffect(m, t(120, 120), byId, 'b', 5).text).toBe('Biscuit is level with Luna. One more vote takes the lead.')
  })
  it('is nothing outside a matchup or against a pet that is gone', () => {
    expect(voteEffect(null, t(1, 1), byId, 'a', 5)).toBeNull()
    expect(voteEffect(m, t(1, 1), new Map([['a', byId.get('a')]]), 'a', 5)).toBeNull()
    expect(voteEffect(m, t(1, 1), byId, 'zz', 5)).toBeNull()
  })
})

describe('tabLine', () => {
  const st = (a, b, over = {}) => matchupStanding({ ...m, ...over }, t(a, b), byId)
  it('says where the pet stands', () => {
    expect(tabLine(st(118, 111), 'a')).toBe('Luna leads by 7')
    expect(tabLine(st(118, 111), 'b')).toBe('Biscuit trails by 7')
    expect(tabLine(st(1200, 50), 'a')).toBe('Luna leads by 1,150')
    expect(tabLine(st(9, 9), 'b')).toBe('Biscuit is tied with Luna')
  })
  it('is nothing before a vote, once decided, or for another pet', () => {
    expect(tabLine(st(0, 0), 'a')).toBeNull()
    expect(tabLine(st(5, 2, { winner_entry_id: 'a' }), 'a')).toBeNull()
    expect(tabLine(st(5, 2), 'zz')).toBeNull()
    expect(tabLine(null, 'a')).toBeNull()
  })
})
