import { describe, expect, it } from 'vitest'
import { rollAt } from '../src/lib/hooks.js'

describe('a rolling number', () => {
  it('starts and ends on the counts, and never passes the target', () => {
    expect(rollAt(100, 250, 0)).toBe(100)
    expect(rollAt(100, 250, 1)).toBe(250)
    expect(rollAt(100, 250, 2)).toBe(250)
    expect(rollAt(100, 250, -1)).toBe(100)
    let last = 100
    for (let k = 0; k <= 1; k += 0.05) {
      const v = rollAt(100, 250, k)
      expect(v).toBeGreaterThanOrEqual(last)
      expect(v).toBeLessThanOrEqual(250)
      last = v
    }
  })
  it('moves fastest first, and rolls down as well as up', () => {
    expect(rollAt(0, 1000, 0.5)).toBe(875)
    expect(rollAt(300, 200, 0.5)).toBe(213)
  })
})
