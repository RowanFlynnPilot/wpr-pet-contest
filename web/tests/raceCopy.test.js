import { describe, expect, it } from 'vitest'
import { raceShareCopy } from '../src/lib/graphics/raceCopy.js'

const side = (id, name, votes) => ({ id, votes, entry: { id, pet_name: name } })
const st = (a, b, extra = {}) => ({ a: side('a', 'Gigi', a), b: side('b', 'Rugby', b), leader: a >= b ? 'a' : 'b', tied: a === b, toTake: Math.abs(a - b) + 1, winner: null, ...extra })
// Wednesday, Dec. 9, 2026, 10 a.m. Central.
const since = Date.UTC(2026, 11, 9, 16)
const race = (changes) => ({ changes, since, biggest: { side: 'b', lead: 189 }, led: { a: 30, b: 70 } })
const base = { label: 'Sweet 16', closesAt: new Date(since + 10 * 3600e3).toISOString(), now: since + 8 * 3600e3 }

describe('what a race image says', () => {
  it('names who took the lead, when, and what it takes back', () => {
    const c = raceShareCopy({ ...base, st: st(172, 350), race: race(4) })
    expect(c.kicker).toBe('Sweet 16 · 2 hours left')
    expect(c.headline).toBe('Rugby took the lead')
    expect(c.sub).toBe('Wednesday at 10 a.m. Gigi needs 179 votes to take it back.')
    expect(c.stats).toEqual([
      { label: 'Lead changes', value: '4' },
      { label: 'Biggest lead', value: 'Rugby by 189' },
      { label: 'Time in front', value: 'Rugby 70%' },
    ])
    expect(c.cta).toBe('Vote at')
  })
  it('says so when one pet has led all the way', () => {
    const c = raceShareCopy({ ...base, st: st(274, 88), race: race(0) })
    expect(c.headline).toBe('Gigi leads by 186')
    expect(c.sub).toMatch(/^In front from the first vote\. Rugby needs 187 votes/)
  })
  it('calls a tie a tie', () => {
    const c = raceShareCopy({ ...base, st: st(90, 90), race: race(2) })
    expect(c.headline).toBe('Level at 90')
  })
  it('reports a finished matchup, and the crown only for the final', () => {
    const done = { ...base, st: st(172, 350, { winner: 'b' }), race: race(1), decided: true }
    const c = raceShareCopy(done)
    expect(c.kicker).toBe('Sweet 16 · Final')
    expect(c.headline).toBe('Rugby advances')
    expect(c.sub).toBe('350 to 172 over Gigi. The lead changed hands once.')
    expect(c.cta).toBe('See the bracket at')
    expect(raceShareCopy({ ...done, final: true }).headline).toBe('Rugby wins the crown')
  })
  it('makes do without a race', () => {
    expect(raceShareCopy({ ...base, st: st(3, 1), race: null }).stats).toEqual([])
  })
})
