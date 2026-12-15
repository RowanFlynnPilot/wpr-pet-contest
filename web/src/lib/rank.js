// Standings, computed with the same tiebreaks the database uses so the page
// never shows a pet "ahead" that close_round would rank behind.
//   Open round: most votes, then earliest submission.
//   Bracket:    most votes, then better (lower) seed.

const ts = (e) => new Date(e.created_at).getTime()

export function rankOpenRound(entries, totals) {
  return entries
    .map((entry) => ({ entry, votes: totals.get(entry.id)?.votes || 0 }))
    .sort((a, b) => b.votes - a.votes || ts(a.entry) - ts(b.entry))
    .map((row, i) => ({ ...row, rank: i + 1 }))
}

// Nobody has voted yet: the round's first minutes. With every count at zero
// the "standings" are only the order the pets were entered in, so the pages
// hold back ranks, the cut line and the projected bracket until a vote
// lands. `known`: the totals have loaded. An unloaded count is not zero.
export function unvoted(entries, totals, known = true) {
  return Boolean(known) && entries.length > 0 && !entries.some((e) => (totals.get(e.id)?.votes || 0) > 0)
}

// Pets that rose `min` places or more over the last day: today's standings
// against yesterday's (today's totals minus each pet's last-24-hour votes),
// both ranked with the open round's tiebreak. Map<entry_id, places up>.
export function climbers(entries, totals, recent, { min = 3 } = {}) {
  if (!recent?.size) return new Map()
  const now = rankOpenRound(entries, totals)
  const before = rankOpenRound(
    entries,
    new Map(entries.map((e) => [e.id, { votes: Math.max(0, (totals.get(e.id)?.votes || 0) - (recent.get(e.id) || 0)) }])),
  )
  const then = new Map(before.map((r) => [r.entry.id, r.rank]))
  const out = new Map()
  for (const r of now) {
    const up = then.get(r.entry.id) - r.rank
    if (up >= min) out.set(r.entry.id, up)
  }
  return out
}

// Votes `me` needs to move ahead of `target` in the open round.
export function votesToPass(me, target) {
  const earlier = ts(me.entry) < ts(target.entry)
  return Math.max(0, target.votes - me.votes + (earlier ? 0 : 1))
}

// Where a pet stands against the qualifying line (the top `size` advance).
export function cutline(ranked, entryId, size) {
  const i = ranked.findIndex((r) => r.entry.id === entryId)
  if (i < 0) return null
  const me = ranked[i]
  if (ranked.length <= size) return { rank: me.rank, qualifying: true, margin: null, total: ranked.length }
  if (me.rank <= size) {
    const chaser = ranked[size]
    return { rank: me.rank, qualifying: true, margin: votesToPass(chaser, me), total: ranked.length }
  }
  return { rank: me.rank, qualifying: false, needed: votesToPass(me, ranked[size - 1]), total: ranked.length }
}

// Head-to-head: who leads, and by how much the trailer needs to take it.
export function matchupStanding(matchup, totals, entriesById) {
  const side = (id) => {
    const entry = entriesById.get(id) || null
    return { id, entry, votes: totals.get(id)?.votes || 0, seed: entry?.seed ?? null }
  }
  const a = side(matchup.entry_a_id)
  const b = side(matchup.entry_b_id)
  const seedOf = (s) => s.seed ?? Number.POSITIVE_INFINITY
  const aLeads = a.votes > b.votes || (a.votes === b.votes && seedOf(a) < seedOf(b))
  const leader = aLeads ? 'a' : 'b'
  const lead = aLeads ? a : b
  const trail = aLeads ? b : a
  const toTake = lead.votes - trail.votes + (seedOf(trail) < seedOf(lead) ? 0 : 1)
  return { a, b, leader, tied: a.votes === b.votes, toTake: Math.max(0, toTake), winner: matchup.winner_entry_id || null }
}

// The worse seed is ahead on votes. A tie goes to the better seed, so it is
// never an upset. While a matchup is live it takes UPSET_MIN votes between the
// two before the lamp lights: one early vote is not an upset. A decided
// matchup is an upset whatever the count.
export const UPSET_MIN = 10
export function isUpset(st) {
  const lead = st.leader === 'a' ? st.a : st.b
  const trail = st.leader === 'a' ? st.b : st.a
  if (st.tied || lead.seed == null || trail.seed == null || lead.seed <= trail.seed) return false
  return Boolean(st.winner) || lead.votes + trail.votes >= UPSET_MIN
}

// Who a matchup would send on: its winner once decided, else the pet in
// front if voting ended now. Null while there is nothing to go on (no
// matchup, a missing pet, no votes yet). For the bracket's next-round slots.
export function advancing(matchup, totals, entriesById) {
  if (!matchup) return null
  if (matchup.winner_entry_id) {
    const entry = entriesById.get(matchup.winner_entry_id)
    return entry ? { entry, through: true } : null
  }
  const st = matchupStanding(matchup, totals || new Map(), entriesById)
  if (!st.a.entry || !st.b.entry || st.a.votes + st.b.votes === 0) return null
  return { entry: st[st.leader].entry, through: false }
}

// What a pack just did in its matchup, for the thank-you screen: the counts
// in `totals` already include the `bought` votes. Null outside a matchup
// with two pets in it.
export function voteEffect(matchup, totals, entriesById, entryId, bought) {
  if (!matchup || !totals) return null
  const st = matchupStanding(matchup, totals, entriesById)
  const me = st.a.id === entryId ? st.a : st.b.id === entryId ? st.b : null
  const opp = me === st.a ? st.b : st.a
  if (!me?.entry || !opp.entry) return null
  const name = me.entry.pet_name
  const other = opp.entry.pet_name
  const gap = Math.abs(me.votes - opp.votes)
  const seedOf = (s) => s.seed ?? Number.POSITIVE_INFINITY
  const ahead = (mine) => mine > opp.votes || (mine === opp.votes && seedOf(me) < seedOf(opp))
  const votes = (n) => `${n.toLocaleString('en-US')} ${n === 1 ? 'vote' : 'votes'}`
  if (ahead(me.votes)) {
    const took = !ahead(me.votes - bought)
    if (gap === 0) return { kind: took ? 'took' : 'leads', text: `${took ? 'Your votes pulled ' + name : name + ' is'} level with ${other}, and a tie goes to ${name}, the better seed.` }
    if (took) return { kind: 'took', text: `Your votes put ${name} in front of ${other}, by ${votes(gap)}.` }
    return { kind: 'leads', text: `${name} now leads ${other} by ${votes(gap)}.` }
  }
  if (gap === 0) return { kind: 'trails', text: `${name} is level with ${other}. One more vote takes the lead.` }
  return { kind: 'trails', text: `${name} is ${votes(gap)} behind ${other}. ${st.toTake.toLocaleString('en-US')} more ${st.toTake === 1 ? 'vote' : 'votes'} would take the lead.` }
}

// Who a pet would meet in the next round: the pet advancing from the
// matchup beside its own. `cols` is bracketSkeleton(). Null in the final,
// once the next matchup is built, or while the other matchup has no votes.
export function nextOpponent(matchup, cols, totalsByRound, entriesById) {
  const i = cols.findIndex((col) => col.slots.some((m) => m && m.id === matchup?.id))
  if (i < 0 || i === cols.length - 1) return null
  const slot = cols[i].slots.findIndex((m) => m && m.id === matchup.id)
  if (cols[i + 1].slots[slot >> 1]) return null
  const beside = cols[i].slots[slot ^ 1]
  const adv = advancing(beside, beside ? totalsByRound.get(beside.round_id) : null, entriesById)
  return adv ? { ...adv, label: cols[i + 1].label } : null
}

// A browser-tab line for a pet in a live matchup ("Luna leads by 7"), so
// the race stays in view from another tab. Null without two pets and a vote.
export function tabLine(st, entryId) {
  const me = st?.a?.id === entryId ? st.a : st?.b?.id === entryId ? st.b : null
  if (!me?.entry || st.winner) return null
  const opp = me === st.a ? st.b : st.a
  if (!opp.entry || me.votes + opp.votes === 0) return null
  const gap = Math.abs(me.votes - opp.votes)
  if (gap === 0) return `${me.entry.pet_name} is tied with ${opp.entry.pet_name}`
  return `${me.entry.pet_name} ${st[st.leader] === me ? 'leads' : 'trails'} by ${gap.toLocaleString('en-US')}`
}
