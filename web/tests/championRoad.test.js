import { describe, expect, it } from 'vitest'
import { championRoad, roadSummary } from '../src/lib/championRoad.js'

const pet = (id, seed) => ({ id, pet_name: id, seed })
const byId = new Map([pet('nova', 6), pet('a', 11), pet('b', 3), pet('c', 2), pet('gigi', 8)].map((e) => [e.id, e]))
const rounds = [
  { id: 'r1', seq: 1, kind: 'open', status: 'resolved' },
  { id: 'r2', seq: 2, kind: 'bracket', status: 'resolved' },
  { id: 'r3', seq: 3, kind: 'bracket', status: 'resolved' },
  { id: 'r4', seq: 4, kind: 'bracket', status: 'resolved' },
  { id: 'r5', seq: 5, kind: 'bracket', status: 'resolved' },
]
const m = (round_id, a, b, w) => ({ id: `${round_id}:${a}`, round_id, entry_a_id: a, entry_b_id: b, winner_entry_id: w })
const matchups = [m('r2', 'nova', 'a', 'nova'), m('r3', 'b', 'nova', 'nova'), m('r4', 'nova', 'c', 'nova'), m('r5', 'gigi', 'nova', 'nova'), m('r2', 'gigi', 'x', 'gigi')]
const t = (pairs) => new Map(pairs.map(([id, votes]) => [id, { votes }]))
const totalsByRound = new Map([
  ['r2', t([['nova', 120], ['a', 40]])],
  ['r3', t([['nova', 300], ['b', 292]])],
  ['r4', t([['nova', 509], ['c', 38]])],
  ['r5', t([['nova', 900], ['gigi', 610]])],
])
const road = () => championRoad({ champId: 'nova', rounds, matchups, totalsByRound, byId, bracketSize: 16 })

describe('championRoad', () => {
  it('lists the bracket rounds in order, with the opponent and both counts', () => {
    const stops = road()
    expect(stops.map((s) => s.label)).toEqual(['Sweet 16', 'Elite Eight', 'Final Four', 'Championship'])
    expect(stops.map((s) => s.opponent.id)).toEqual(['a', 'b', 'c', 'gigi'])
    expect(stops[1]).toMatchObject({ votes: 300, against: 292, margin: 8 })
  })

  it('marks a win over a better seed, never one over a worse seed', () => {
    expect(road().map((s) => s.upset)).toEqual([false, true, true, false])
  })

  it('treats an opponent who left the contest as a walkover, with no count', () => {
    const gone = new Map(byId)
    gone.delete('c')
    const stop = championRoad({ champId: 'nova', rounds, matchups, totalsByRound, byId: gone })[2]
    expect(stop).toMatchObject({ opponent: null, walkover: true, margin: null, upset: false })
  })

  it('leaves out rounds that are not decided and matchups the pet did not win', () => {
    const live = rounds.map((r) => (r.seq === 5 ? { ...r, status: 'open' } : r))
    expect(championRoad({ champId: 'nova', rounds: live, matchups, totalsByRound, byId }).length).toBe(3)
    expect(championRoad({ champId: 'gigi', rounds, matchups, totalsByRound, byId }).map((s) => s.seq)).toEqual([2])
    expect(championRoad({ champId: null, rounds, matchups })).toEqual([])
  })
})

describe('roadSummary', () => {
  it('adds up the run and finds the closest call', () => {
    const sum = roadSummary(road())
    expect(sum).toMatchObject({ wins: 4, votes: 1829, upsets: 2 })
    expect(sum.closest.label).toBe('Elite Eight')
  })

  it('has no closest call when every round was a walkover', () => {
    expect(roadSummary([{ walkover: true, votes: 0 }]).closest).toBe(null)
  })
})
