import { describe, expect, it } from 'vitest'
import { voteRise } from '../src/lib/leadChange.js'

describe('voteRise', () => {
  const seen = { key: 'a', value: 40, base: 90 }
  it('is the votes that just landed', () => {
    expect(voteRise(seen, { key: 'a', value: 65 })).toBe(25)
  })
  it('is nothing on the first counts to arrive', () => {
    expect(voteRise({ key: 'a', value: 0, base: 0 }, { key: 'a', value: 65 })).toBe(0)
  })
  it('counts a first pack for a pet whose opponent already has votes', () => {
    expect(voteRise({ key: 'a', value: 0, base: 12 }, { key: 'a', value: 5 })).toBe(5)
  })
  it('is nothing for another pet, a count going down, or a round not taking votes', () => {
    expect(voteRise(seen, { key: 'b', value: 65 })).toBe(0)
    expect(voteRise(seen, { key: 'a', value: 15 })).toBe(0)
    expect(voteRise(seen, { key: 'a', value: 65 }, false)).toBe(0)
  })
})
