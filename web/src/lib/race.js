// The race so far in one matchup, from each pet's votes hour by hour
// (entry_round_hourly, 0040). Counts only: who was ahead when, never a voter.

const HOUR = 3600e3

// hourly: Map<entry_id, [{ t, votes }]>, each t the start of an hour.
// from, to: the round's opening and closing (ms); now: the clock (ms).
// aVotes, bVotes: the totals on the board, so the lines end where it does.
// Returns { points: [{ t, a, b }], max, changes, end } or null when there is
// nothing to draw yet.
export function raceSeries(hourly, aId, bId, { from, to, now, aVotes = null, bVotes = null }) {
  if (!hourly || !Number.isFinite(from) || !Number.isFinite(to) || to <= from) return null
  const end = Math.min(Math.max(now, from), to)
  const add = new Map()
  const put = (id, side) => {
    for (const r of hourly.get(id) || []) {
      // An hour's votes are all in by the end of that hour.
      const t = Math.min(Math.max(r.t + HOUR, from), end)
      const cur = add.get(t) || { a: 0, b: 0 }
      cur[side] += r.votes
      add.set(t, cur)
    }
  }
  put(aId, 'a')
  put(bId, 'b')
  const points = [{ t: from, a: 0, b: 0 }]
  let a = 0
  let b = 0
  for (const t of [...add.keys()].sort((x, y) => x - y)) {
    a += add.get(t).a
    b += add.get(t).b
    if (t === from) points[0] = { t, a, b }
    else points.push({ t, a, b })
  }
  const last = points[points.length - 1]
  const fin = { t: end, a: aVotes ?? a, b: bVotes ?? b }
  if (last.t === end) points[points.length - 1] = fin
  else points.push(fin)
  if (points.length < 3 || fin.a + fin.b === 0) return null

  // A lead change: the pet in front is not the pet that was last in front.
  // `since` is when the pet now in front last took the lead; `biggest` the
  // widest margin either pet has had.
  let changes = 0
  let front = 0
  let since = null
  let biggest = { side: null, lead: 0 }
  const flips = []
  for (const p of points) {
    const s = Math.sign(p.a - p.b)
    if (s && s !== front) {
      if (front) {
        changes += 1
        flips.push({ t: p.t, side: s > 0 ? 'a' : 'b' })
      }
      since = p.t
    }
    if (s) front = s
    if (Math.abs(p.a - p.b) > biggest.lead) biggest = { side: s > 0 ? 'a' : 'b', lead: Math.abs(p.a - p.b) }
  }
  // How long each pet has been in front: the stretch after each point goes
  // to whichever led at it (from level, to whichever leads at the next).
  const led = { a: 0, b: 0 }
  for (let i = 0; i < points.length - 1; i++) {
    const s = Math.sign(points[i].a - points[i].b) || Math.sign(points[i + 1].a - points[i + 1].b)
    if (s) led[s > 0 ? 'a' : 'b'] += points[i + 1].t - points[i].t
  }
  // The single biggest hour either pet has had.
  let bigHour = null
  for (const [id, side] of [[aId, 'a'], [bId, 'b']]) {
    for (const r of hourly.get(id) || []) if (!bigHour || r.votes > bigHour.votes) bigHour = { side, votes: r.votes, t: r.t }
  }
  return {
    led,
    bigHour,
    points,
    max: Math.max(...points.map((p) => Math.max(p.a, p.b)), 1),
    changes,
    end,
    front: front > 0 ? 'a' : front < 0 ? 'b' : null,
    since,
    biggest,
    // Each time the lead changed hands: when, and who took it.
    flips,
  }
}

// The hours at which a new day starts in the newsroom's time zone, inside
// (from, to): where the chart rules its days.
export function dayStarts(from, to, timeZone) {
  const hourOf = new Intl.DateTimeFormat('en-US', { timeZone, hour: 'numeric', hourCycle: 'h23' })
  const out = []
  for (let t = Math.ceil(from / HOUR) * HOUR; t < to; t += HOUR) {
    if (t > from && Number(hourOf.format(t)) === 0) out.push(t)
  }
  return out
}

// A smooth line through points that never dips where the counts only rise
// (monotone cubic, Fritsch-Carlson): [{ x, y }] with x increasing, to an
// SVG path. A count cannot fall between two hours, and neither does this.
export function monotonePath(pts) {
  const n = pts.length
  if (n === 0) return ''
  const f = (v) => v.toFixed(1)
  if (n === 1) return `M${f(pts[0].x)} ${f(pts[0].y)}`
  const dx = []
  const m = []
  for (let i = 0; i < n - 1; i++) {
    dx.push(pts[i + 1].x - pts[i].x)
    m.push(dx[i] ? (pts[i + 1].y - pts[i].y) / dx[i] : 0)
  }
  const t = [m[0]]
  for (let i = 1; i < n - 1; i++) {
    t.push(m[i - 1] * m[i] <= 0 ? 0 : (3 * (dx[i - 1] + dx[i])) / ((2 * dx[i] + dx[i - 1]) / m[i - 1] + (dx[i] + 2 * dx[i - 1]) / m[i]))
  }
  t.push(m[n - 2])
  let d = `M${f(pts[0].x)} ${f(pts[0].y)}`
  for (let i = 0; i < n - 1; i++) {
    const a = pts[i]
    const b = pts[i + 1]
    d += `C${f(a.x + dx[i] / 3)} ${f(a.y + (t[i] * dx[i]) / 3)} ${f(b.x - dx[i] / 3)} ${f(b.y - (t[i + 1] * dx[i]) / 3)} ${f(b.x)} ${f(b.y)}`
  }
  return d
}

// Where "lately" starts: the top of the hour before this one, so the window
// is always between one and two hours and its label is a round time.
export const recentSince = (now) => Math.floor(now / HOUR) * HOUR - HOUR

// Votes a pet has had in the hours starting at `since` or later.
export function recentVotes(hourly, id, since) {
  let n = 0
  for (const r of hourly?.get(id) || []) if (r.t >= since) n += r.votes
  return n
}

// The round at a glance, for the strip over the matchups. standings:
// matchupStanding() for each matchup with both pets in it.
export function roundPulse(hourly, standings, { from, to, now }) {
  const since = recentSince(now)
  let votes = 0
  let recent = 0
  let changes = 0
  let closest = null
  for (const st of standings) {
    votes += st.a.votes + st.b.votes
    recent += recentVotes(hourly, st.a.id, since) + recentVotes(hourly, st.b.id, since)
    changes += raceSeries(hourly, st.a.id, st.b.id, { from, to, now, aVotes: st.a.votes, bVotes: st.b.votes })?.changes || 0
    const gap = Math.abs(st.a.votes - st.b.votes)
    if (!st.winner && st.a.votes + st.b.votes > 0 && (!closest || gap < closest.gap)) closest = { gap, st }
  }
  return { votes, recent, changes, closest, since }
}

// A matchup is "heating up" on this many votes lately, at least.
export const HOT_MIN = 10

// The one matchup with the most votes lately, for its lamp: matchups are
// rows with id, entry_a_id and entry_b_id. Null when none has HOT_MIN, or
// when two share the most (a lamp on every card says nothing).
export function hottestMatchup(hourly, matchups, since, min = HOT_MIN) {
  let best = null
  let tied = false
  for (const m of matchups || []) {
    if (!m.entry_a_id || !m.entry_b_id || m.winner_entry_id) continue
    const votes = recentVotes(hourly, m.entry_a_id, since) + recentVotes(hourly, m.entry_b_id, since)
    if (votes < min) continue
    if (!best || votes > best.votes) {
      best = { id: m.id, votes }
      tied = false
    } else if (votes === best.votes) tied = true
  }
  return best && !tied ? best : null
}
