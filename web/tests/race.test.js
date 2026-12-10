import { describe, expect, it } from 'vitest'
import { dayStarts, monotonePath, raceSeries, hottestMatchup, recentSince, recentVotes, roundPulse } from '../src/lib/race.js'

const HOUR = 3600e3
const from = Date.UTC(2026, 11, 6, 2) // Sat., Dec. 5, 8 p.m. Central
const to = from + 96 * HOUR
const h = (n, votes) => ({ t: from + n * HOUR, votes })

describe('raceSeries', () => {
  it('adds each hour up and counts the lead changing hands', () => {
    const hourly = new Map([
      ['a', [h(0, 5), h(3, 1), h(10, 20)]],
      ['b', [h(1, 8), h(4, 2)]],
    ])
    const r = raceSeries(hourly, 'a', 'b', { from, to, now: from + 20 * HOUR })
    expect(r.points[0]).toEqual({ t: from, a: 0, b: 0 })
    expect(r.points.at(-1)).toEqual({ t: from + 20 * HOUR, a: 26, b: 10 })
    // a led, b passed it in the second hour, a took it back in the eleventh.
    expect(r.changes).toBe(2)
    expect(r.max).toBe(26)
  })

  it('ends on the totals the board shows', () => {
    const hourly = new Map([['a', [h(0, 5), h(2, 5)]], ['b', [h(1, 3)]]])
    const r = raceSeries(hourly, 'a', 'b', { from, to, now: from + 5 * HOUR, aVotes: 12, bVotes: 3 })
    expect(r.points.at(-1)).toEqual({ t: from + 5 * HOUR, a: 12, b: 3 })
    expect(r.changes).toBe(0)
  })

  it('never runs past the close, and a tie is not a lead change', () => {
    const hourly = new Map([['a', [h(0, 4), h(95, 2)]], ['b', [h(1, 4), h(2, 1)]]])
    const r = raceSeries(hourly, 'a', 'b', { from, to, now: to + 9 * HOUR })
    expect(r.points.at(-1).t).toBe(to)
    expect(r.points.every((p) => p.t <= to)).toBe(true)
    // a, level, b, then a again at the buzzer.
    expect(r.changes).toBe(2)
  })

  it('is nothing until there is a race to draw', () => {
    expect(raceSeries(new Map(), 'a', 'b', { from, to, now: from + HOUR })).toBeNull()
    expect(raceSeries(new Map([['a', [h(0, 1)]]]), 'a', 'b', { from, to, now: from + 30 * 60e3 })).toBeNull()
    expect(raceSeries(null, 'a', 'b', { from, to, now: from })).toBeNull()
  })
})

describe('dayStarts', () => {
  it('rules each midnight in the newsroom’s time zone', () => {
    const days = dayStarts(from, to, 'America/Chicago')
    expect(days).toHaveLength(4)
    expect(days[0]).toBe(Date.UTC(2026, 11, 6, 6))
  })
})

describe('raceSeries flips', () => {
  it('marks each lead change with who took it', () => {
    const hourly = new Map([
      ['a', [h(0, 5), h(10, 20)]],
      ['b', [h(1, 8), h(4, 2)]],
    ])
    const r = raceSeries(hourly, 'a', 'b', { from, to, now: from + 20 * HOUR })
    expect(r.flips).toEqual([
      { t: from + 2 * HOUR, side: 'b' },
      { t: from + 11 * HOUR, side: 'a' },
    ])
  })
})

describe('monotonePath', () => {
  const ys = (d) => [...d.matchAll(/[MC ]?(-?[\d.]+) (-?[\d.]+)/g)].map((m) => Number(m[2]))
  it('passes through every point and never leaves their range', () => {
    // Counts rising on a chart whose y runs downward: flat, a jump, flat.
    const pts = [{ x: 0, y: 100 }, { x: 10, y: 100 }, { x: 20, y: 20 }, { x: 30, y: 20 }, { x: 40, y: 5 }]
    const d = monotonePath(pts)
    expect(d.startsWith('M0.0 100.0')).toBe(true)
    expect(d.endsWith('40.0 5.0')).toBe(true)
    for (const y of ys(d)) {
      expect(y).toBeLessThanOrEqual(100)
      expect(y).toBeGreaterThanOrEqual(5)
    }
  })
  it('handles one point and none', () => {
    expect(monotonePath([])).toBe('')
    expect(monotonePath([{ x: 1, y: 2 }])).toBe('M1.0 2.0')
  })
})

describe('the wider figures', () => {
  const hourly = new Map([
    ['a', [h(0, 5), h(10, 20)]],
    ['b', [h(1, 8), h(4, 2)]],
    ['c', [h(18, 3)]],
    ['d', [h(19, 9)]],
  ])
  const now = from + 20 * HOUR
  it('says how long each pet led and the biggest hour', () => {
    const r = raceSeries(hourly, 'a', 'b', { from, to, now })
    // a from hour 1 to 2 and from 11 on; b from 2 to 11.
    expect(r.led).toEqual({ a: 11 * HOUR, b: 9 * HOUR })
    expect(r.bigHour).toEqual({ side: 'a', votes: 20, t: from + 10 * HOUR })
  })
  it('counts votes since the top of the hour before this one', () => {
    const since = recentSince(now + 25 * 60e3)
    expect(since).toBe(from + 19 * HOUR)
    expect(recentVotes(hourly, 'd', since)).toBe(9)
    expect(recentVotes(hourly, 'c', since)).toBe(0)
    expect(recentVotes(null, 'c', since)).toBe(0)
  })
  it('sums a round up', () => {
    const side = (id, votes) => ({ id, votes, entry: {} })
    const standings = [
      { a: side('a', 25), b: side('b', 10), winner: null },
      { a: side('c', 3), b: side('d', 9), winner: null },
    ]
    const p = roundPulse(hourly, standings, { from, to, now: now + 25 * 60e3 })
    expect(p.votes).toBe(47)
    expect(p.recent).toBe(9)
    expect(p.changes).toBe(3)
    expect(p.closest.gap).toBe(6)
  })
})

describe('the matchup heating up', () => {
  const since = from + 19 * HOUR
  const m = (id, a, b, w = null) => ({ id, entry_a_id: a, entry_b_id: b, winner_entry_id: w })
  const hourly = new Map([
    ['a', [h(19, 8), h(2, 50)]],
    ['b', [h(20, 6)]],
    ['c', [h(19, 9)]],
    ['d', [h(19, 3)]],
  ])
  it('is the one with the most votes lately', () => {
    expect(hottestMatchup(hourly, [m(1, 'a', 'b'), m(2, 'c', 'd')], since)).toEqual({ id: 1, votes: 14 })
  })
  it('needs enough votes, an open matchup, and no tie for the most', () => {
    expect(hottestMatchup(hourly, [m(2, 'c', 'e')], since)).toBe(null)
    expect(hottestMatchup(hourly, [m(1, 'a', 'b', 'a'), m(2, 'c', 'd')], since)).toEqual({ id: 2, votes: 12 })
    expect(hottestMatchup(hourly, [m(1, 'a', 'b'), m(3, 'a', 'b')], since)).toBe(null)
    expect(hottestMatchup(null, [m(1, 'a', 'b')], since)).toBe(null)
  })
})
