import { describe, expect, it } from 'vitest'
import { bracketNote, inPoolRange, ordinal, poolPlaces, qualifyLine, safeSize } from '../src/lib/qualify.js'

describe('who makes the bracket, in words', () => {
  it('without Last Chance the whole bracket qualifies', () => {
    expect(safeSize(16, false)).toBe(16)
    expect(qualifyLine(16, false)).toBe('The top 16 make the bracket')
    expect(bracketNote(16, false)).toBe('The top 16 make the bracket, where every total starts over.')
    expect(inPoolRange(16, 16, false)).toBe(false)
  })

  it('with Last Chance the last place is not promised to 16th', () => {
    expect(safeSize(16, true)).toBe(15)
    expect(qualifyLine(16, true)).toBe('The top 15 make the bracket, and 16th through 20th go to Last Chance for the last spot')
    expect(qualifyLine(16, true, { when: 'when the Open Round closes' })).toBe(
      'The top 15 when the Open Round closes make the bracket, and 16th through 20th go to Last Chance for the last spot',
    )
    expect(bracketNote(16, true)).toMatch(/^The top 15 make the bracket, and 16th through 20th .* In the bracket, every total starts over\.$/)
  })

  it('the pool is places size to size + 4', () => {
    expect([15, 16, 20, 21].map((r) => inPoolRange(r, 16, true))).toEqual([false, true, true, false])
    expect(poolPlaces(8)).toBe('8th through 12th')
  })

  it('ordinals', () => {
    expect([1, 2, 3, 4, 11, 12, 13, 21, 22, 23, 32].map(ordinal)).toEqual(['1st', '2nd', '3rd', '4th', '11th', '12th', '13th', '21st', '22nd', '23rd', '32nd'])
  })
})
