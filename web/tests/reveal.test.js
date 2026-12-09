import { describe, expect, it } from 'vitest'
import { countAt, revealRound, roundSummary } from '../src/lib/reveal.js'

const HOUR = 3600e3
const t0 = Date.UTC(2026, 11, 10, 2, 17)
const r = (seq, status, resolvedAgoH = null, kind = 'bracket') => ({ id: `r${seq}`, seq, kind, status, resolved_at: resolvedAgoH == null ? null : new Date(t0 - resolvedAgoH * HOUR).toISOString() })

describe('revealRound', () => {
  it('is the latest finished bracket round, for two days', () => {
    const rounds = [r(1, 'resolved', 100, 'open'), r(2, 'resolved', 1), r(3, 'open')]
    expect(revealRound(rounds, t0).id).toBe('r2')
    expect(revealRound([r(2, 'resolved', 100), r(3, 'resolved', 3), r(4, 'pending')], t0).id).toBe('r3')
    expect(revealRound([r(2, 'resolved', 49)], t0)).toBeNull()
  })
  it('is never the Open Round, and nothing before a bracket round ends', () => {
    expect(revealRound([r(1, 'resolved', 1, 'open'), r(2, 'open')], t0)).toBeNull()
    expect(revealRound([], t0)).toBeNull()
    expect(revealRound(null, t0)).toBeNull()
  })
})

describe('roundSummary', () => {
  const st = (aSeed, a, bSeed, b) => ({ a: { id: 'a', seed: aSeed, votes: a }, b: { id: 'b', seed: bSeed, votes: b }, leader: a >= b ? 'a' : 'b', tied: a === b, winner: a >= b ? 'a' : 'b' })
  it('counts upsets, votes and the narrowest margin', () => {
    const s = roundSummary([st(1, 274, 16, 88), st(8, 172, 9, 350), st(4, 429, 13, 356)])
    expect(s).toEqual({ matchups: 3, upsets: 1, closest: 73, votes: 1669 })
  })
  it('is empty-safe', () => {
    expect(roundSummary([])).toEqual({ matchups: 0, upsets: 0, closest: null, votes: 0 })
  })
})

describe('countAt', () => {
  it('climbs both at one pace: the lower count stops, the higher runs on', () => {
    expect(countAt(100, 300, 0)).toEqual({ a: 0, b: 0 })
    expect(countAt(100, 300, 0.25)).toEqual({ a: 75, b: 75 })
    expect(countAt(100, 300, 0.5)).toEqual({ a: 100, b: 150 })
    expect(countAt(100, 300, 1)).toEqual({ a: 100, b: 300 })
    expect(countAt(100, 300, 7)).toEqual({ a: 100, b: 300 })
  })
})
