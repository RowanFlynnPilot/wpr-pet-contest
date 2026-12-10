import { describe, expect, it } from 'vitest'
import { finalHour, finalMinutes, tooClose } from '../src/lib/finalHour.js'
import { raceSeries } from '../src/lib/race.js'

const closes = '2026-12-14T02:00:00Z'
const at = (minutesLeft, over = {}) => ({ phase: 'voting', round: { closes_at: closes }, now: new Date(closes).getTime() - minutesLeft * 60e3, ...over })

describe('finalMinutes', () => {
  it('runs for the last ten minutes only', () => {
    expect(finalMinutes(at(11))).toBeNull()
    expect(finalMinutes(at(10))).toBe(closes)
    expect(finalMinutes(at(1))).toBe(closes)
    expect(finalMinutes(at(0))).toBeNull()
    expect(finalMinutes(at(5, { phase: 'counting' }))).toBeNull()
  })
})

describe('finalHour', () => {
  it('runs for the last 60 minutes of voting and no longer', () => {
    expect(finalHour(at(61))).toBeNull()
    expect(finalHour(at(60))).toBe(closes)
    expect(finalHour(at(1))).toBe(closes)
    expect(finalHour(at(0))).toBeNull()
    expect(finalHour(at(-5))).toBeNull()
  })
  it('is only for a round taking votes', () => {
    expect(finalHour(at(30, { phase: 'counting' }))).toBeNull()
    expect(finalHour(at(30, { round: null }))).toBeNull()
    expect(finalHour(null)).toBeNull()
  })
})

describe('tooClose', () => {
  const st = (a, b, over = {}) => ({ a: { entry: {}, votes: a }, b: { entry: {}, votes: b }, winner: null, ...over })
  it('flags a matchup within 50 votes, or a tenth of its votes, either way', () => {
    expect(tooClose(st(100, 150))).toBe(true)
    expect(tooClose(st(150, 100))).toBe(true)
    expect(tooClose(st(430, 456))).toBe(true)
    expect(tooClose(st(420, 377))).toBe(true)
    expect(tooClose(st(100, 151))).toBe(false)
    expect(tooClose(st(133, 92))).toBe(true)
    expect(tooClose(st(274, 88))).toBe(false)
    // A tenth of the votes, once that is more than 50.
    expect(tooClose(st(1000, 1200))).toBe(true)
    expect(tooClose(st(1000, 1230))).toBe(false)
    expect(tooClose(st(0, 0))).toBe(true)
  })
  it('never a decided matchup or one missing a pet', () => {
    expect(tooClose(st(5, 6, { winner: 'x' }))).toBe(false)
    expect(tooClose({ a: { entry: null, votes: 1 }, b: { entry: {}, votes: 1 }, winner: null })).toBe(false)
  })
})

describe('raceSeries figures', () => {
  const HOUR = 3600e3
  const from = Date.UTC(2026, 11, 6, 2)
  const h = (n, votes) => ({ t: from + n * HOUR, votes })
  it('says who is in front, since when, and the biggest lead', () => {
    const hourly = new Map([
      ['a', [h(0, 5), h(10, 20)]],
      ['b', [h(1, 8), h(4, 2)]],
    ])
    const r = raceSeries(hourly, 'a', 'b', { from, to: from + 96 * HOUR, now: from + 20 * HOUR })
    expect(r.front).toBe('a')
    expect(r.since).toBe(from + 11 * HOUR)
    expect(r.biggest).toEqual({ side: 'a', lead: 15 })
  })
})
