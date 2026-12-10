import { describe, expect, it } from 'vitest'
import { kickoffRound } from '../src/lib/kickoff.js'

const opens = '2026-12-10T02:12:00Z'
const at = (hours, over = {}) => ({ phase: 'voting', round: { id: 'r3', kind: 'bracket', opens_at: opens }, now: new Date(opens).getTime() + hours * 3600e3, ...over })

describe('kickoffRound', () => {
  it('is the bracket round for its first 24 hours', () => {
    expect(kickoffRound(at(0)).id).toBe('r3')
    expect(kickoffRound(at(23.9)).id).toBe('r3')
    expect(kickoffRound(at(24.1))).toBeNull()
    expect(kickoffRound(at(-1))).toBeNull()
  })
  it('is never the Open Round, or a round not taking votes', () => {
    expect(kickoffRound(at(1, { round: { id: 'r1', kind: 'open', opens_at: opens } }))).toBeNull()
    expect(kickoffRound(at(1, { phase: 'counting' }))).toBeNull()
    expect(kickoffRound(at(1, { round: null }))).toBeNull()
    expect(kickoffRound(null)).toBeNull()
  })
})
