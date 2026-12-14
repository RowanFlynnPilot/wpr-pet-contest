// A stand-in for the contest's API, pure and in memory: a fixed, deterministic
// contest in any of its four phases, the PostgREST filters the front end uses,
// placeholder photos, and toy versions of the writes (a checkout with no
// Stripe behind it, a free vote with code 123456, an owner's goal).
//
// Two things run it: scripts/mock-api.mjs serves it over HTTP for local work,
// the audit and the screenshot deck; src/demo/shim.js answers the app's own
// fetch calls with it inside the browser, so a build with no backend at all
// can be opened on a phone. Reads only, plus the toys; nothing persists.

// Sample answers for the demo's "Get to know" cards.
const NICKNAMES = ['Biscuit Boy', 'Little Bear', 'The Mayor', 'Noodle', 'Sir Fluff', 'Bean', 'Captain', 'Peanut', 'Tank', 'Princess Pickle', 'Bubba', 'Moo']
const FAVORITES = ['the squeaky hedgehog', 'cheese, any cheese', 'sunbeams on the couch', 'car rides to the bank', 'A tennis ball with no fuzz left', 'The empty box, not the gift', 'belly rubs, on demand', 'snow']
const TRICKS = ['Sneezes when excited', 'Opens the fridge', 'Sings along to the smoke alarm', 'High-fives for a treat', 'Sleeps with all four paws up', 'Hides socks in the yard', 'Rings a bell to go out']

const NAMES = ['Biscuit', 'Luna', 'Moose', 'Pickles', 'Juniper', 'Otis', 'Waffles', 'Maple', 'Tater Tot', 'Clementine',
  'Rocco', 'Pepper', 'Gus', 'Noodle', 'Hazel', 'Brisket', 'Olive', 'Ziggy', 'Butterbean', 'Mabel',
  'Sir Reginald Fluffington III', 'Pretzel', 'Dot', 'Ranger']
const TOWNS = ['Wausau', 'Weston', 'Schofield', 'Rothschild', 'Mosinee', 'Kronenwetter', 'Rib Mountain', 'Merrill']
const SPECIES = ['dog', 'cat', 'dog', 'other']
const HOUR = 3600e3
const DAY = 24 * HOUR
// 'coming': the announcement's two weeks, after open_submissions and before
// the window opens (no pets yet).
export const PHASES = ['coming', 'submissions', 'open', 'lastchance', 'bracket', 'complete']

// The worst realistic pets (break-ui), within the limits the entry form and
// submit-entry enforce: pet name 40, town 60, caption 280, the "Get to know"
// answers 40, 60 and 80. Spread across the first rows, as real data would
// be. Dev only: the mock API serves it on /__data?set=worst; the published
// demo never does.
export const DATASETS = ['demo', 'worst', 'one', 'empty', 'many']
const WORST = [
  {
    pet_name: 'Princess Buttercup Snickerdoodle McFluff',
    town: 'Town of Wausau, by Rib Mountain State Park',
    caption:
      'Rescued from a ditch outside Hatley in the 2019 ice storm, she now runs the house: three cats, two kids, one very patient husky. She has opinions about the mail carrier, the vacuum and every squirrel in Marathon County, and she shares all of them at 5 a.m. Vote early and often!',
    profile_nickname: 'The Duke of Snuggles, Lord of the Couch',
    profile_favorite: 'Stealing warm laundry straight out of the dryer, every time',
    profile_trick: 'Opens the treat drawer, eats exactly one, and closes it again so nobody can tell',
    goal_votes: 25000,
  },
  { pet_name: 'Mo', town: 'Merrill', caption: null, profile_nickname: null, profile_favorite: null, profile_trick: null },
  { pet_name: 'Supercalifragilisticexpialidocious', town: 'Kronenwetter', caption: 'Yes, that is his real name. The vet calls him Super.', profile_favorite: 'Squishmallows/Daycare at Animal House!' },
  { pet_name: 'Mr. "Beans" O\'Malley & Co.', town: 'Rib Mountain', caption: 'Answers to <Beans> & treats.' },
  { pet_name: '🐾 Pumpkin Spice 🎃', town: 'Schofield' },
  { pet_name: 'Npauj Npaim', town: 'Wausau', caption: 'Her name means butterfly in Hmong.' },
  { pet_name: 'Zoë', town: 'Weston' },
  { pet_name: 'Señor Bigotes', town: 'Rothschild' },
  // A photo that fails to load (moved, or blocked).
  { pet_name: 'Biscuit', photo_path: 'mock/missing.jpg', thumb_path: 'mock/missing.jpg' },
]
// Votes for the rows above, so they reach the boards: a five-figure leader,
// then two more, a pet on exactly one vote and one on none.
const WORST_VOTES = { 0: 12480, 2: 11902, 3: 10077, 1: 1, 6: 0 }
export const PHOTO_COUNT = NAMES.length
const id = (prefix, n) => `${prefix}000000-0000-0000-0000-${String(n).padStart(12, '0')}`
const iso = (ms) => new Date(ms).toISOString()

// Deterministic "random" so every run draws the same contest.
const rand = (seed) => {
  let x = Math.sin(seed * 9301 + 49297) * 233280
  return x - Math.floor(x)
}

// A placeholder pet: a face on a tinted square, a different tint per pet.
export function photo(n) {
  const hue = (n * 47) % 360
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 800" width="800" height="800">
<defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="hsl(${hue} 45% 62%)"/><stop offset="1" stop-color="hsl(${hue} 40% 42%)"/></linearGradient></defs>
<rect width="800" height="800" fill="url(#g)"/>
<circle cx="400" cy="430" r="190" fill="#f8f3ea"/>
<circle cx="335" cy="390" r="26" fill="#2a2a2a"/><circle cx="465" cy="390" r="26" fill="#2a2a2a"/>
<ellipse cx="400" cy="480" rx="38" ry="28" fill="#3b2c26"/>
<path d="M250 300 L230 160 L340 250 Z M550 300 L570 160 L460 250 Z" fill="#f8f3ea"/>
</svg>`
}

// PostgREST filters the front end uses: eq, neq, in, order, limit, offset.
export function query(rows, params) {
  let out = rows
  for (const [key, raw] of params) {
    if (['select', 'order', 'limit', 'offset'].includes(key)) continue
    const m = raw.match(/^(eq|neq|in)\.(.*)$/)
    if (!m) continue
    const [, op, value] = m
    if (op === 'eq') out = out.filter((r) => String(r[key]) === value)
    if (op === 'neq') out = out.filter((r) => String(r[key]) !== value)
    if (op === 'in') {
      const set = new Set(value.replace(/^\(|\)$/g, '').split(',').map((v) => v.replace(/^"|"$/g, '')))
      out = out.filter((r) => set.has(String(r[key])))
    }
  }
  const order = params.get('order')
  if (order) {
    const [col, dir] = order.split(',')[0].split('.')
    out = [...out].sort((a, b) => (a[col] < b[col] ? -1 : a[col] > b[col] ? 1 : 0) * (dir === 'desc' ? -1 : 1))
  }
  const offset = Number(params.get('offset') || 0)
  const limit = params.has('limit') ? Number(params.get('limit')) : out.length
  return out.slice(offset, offset + limit)
}

// One mock: a phase, a vote scale (VOTE_SCALE: how do five-figure counts
// fit?), and the toys' memory for as long as it lives.
export function createMock({ phase = 'open', scale = 1, region = 'Marathon County', towns = TOWNS, photos = 'svg', dataset = 'demo' } = {}) {
  let current = PHASES.includes(phase) ? phase : 'open'
  // Minutes until the live bracket round closes, to see the final hour (dev only).
  let closing = 0
  // The live bracket round opened a moment ago: nobody has voted (dev only).
  let fresh = false
  // Which bracket round is the live one: 2 the first, 4 the Final Four, 5 the Championship (dev only).
  let stage = 2
  let data = DATASETS.includes(dataset) ? dataset : 'demo'
  const townList = towns && towns.length ? towns : TOWNS
  // 'jpg': the sample photos in public/sample-pets; 'svg': the drawn faces.
  const ext = photos === 'jpg' ? 'jpg' : 'svg'
  const voteScale = Math.max(1, Number(scale) || 1)
  const intents = new Map() // id -> { id, round_id, entry_id, votes, cents, multiplier }
  const paid = [] // settled intents, in order
  // Sample cheers for the demo's feed and pet pages: a code, sometimes a name.
  const CHEER_CODES = ['go', 'paws', 'cutest', 'love', 'champion', 'shelters']
  const CHEER_NAMES = ['Jo', null, 'Maria', 'Dev', null, 'Kim', 'Sam', null]
  const WORST_CHEER_NAMES = ['Mary-Catherine Ann', null, 'Aleksandra', 'Bartholomew', null, 'Jo', 'Nguyễn Thị Hoa', null]
  const sampleCheer = (i) => (i % 3 === 2 ? { cheer: null, cheer_name: null } : { cheer: CHEER_CODES[i % 6], cheer_name: (data === 'worst' ? WORST_CHEER_NAMES : CHEER_NAMES)[i % 8] })
  const devices = new Map() // token -> { email, voted }
  const challenges = new Map() // id -> email

  function state() {
    const now = Date.now()
    // One pet or none only make sense while entries are open; 1,000 is the
    // Open Round's gallery at scale.
    const coming = current === 'coming'
    const names = coming || data === 'empty' ? [] : data === 'one' ? NAMES.slice(0, 1) : data === 'many' ? Array.from({ length: 1000 }, (_, i) => `${NAMES[i % NAMES.length]}${i >= NAMES.length ? ` ${Math.floor(i / NAMES.length) + 1}` : ''}`) : NAMES
    const entries = names.map((name, i) => ({
      id: id('e1', i + 1),
      contest_id: id('c1', 1),
      pet_name: name,
      species: SPECIES[i % SPECIES.length],
      town: townList[i % townList.length],
      caption: i % 3 === 0 ? 'Sleeps 20 hours a day and guards the couch for the other four.' : null,
      // "Get to know" answers (0026) on most pets, none on some, as entrants will.
      profile_nickname: i % 4 === 3 ? null : NICKNAMES[i % NICKNAMES.length],
      profile_favorite: i % 5 === 4 ? null : FAVORITES[i % FAVORITES.length],
      profile_trick: i % 3 === 2 ? null : TRICKS[i % TRICKS.length],
      photo_path: `mock/${(i % NAMES.length) + 1}.${ext}`,
      thumb_path: `mock/${(i % NAMES.length) + 1}.${ext}`,
      shelter_id: i === 7 ? id('5e', 1) : null,
      seed: null,
      goal_votes: i === 0 ? 300 : null,
      status: 'approved',
      created_at: iso(now - 9 * DAY + i * HOUR),
      ...(data === 'worst' ? WORST[i] || {} : {}),
    }))

    const submissions = coming || current === 'submissions' || data === 'one' || data === 'empty'
    const lastChance = current === 'lastchance'
    const contest = {
      id: id('c1', 1), year: 2026, name: `Cutest Pet in ${region}`,
      status: submissions ? 'submissions_open' : current === 'complete' ? 'complete' : 'voting',
      beneficiary_split_pct: 50, bracket_size: 16, bracket_round_hours: 48,
      submissions_open_at: iso(coming ? now + 6 * DAY : submissions ? now - 3 * DAY : now - 14 * DAY),
      submissions_close_at: iso(coming ? now + 12 * DAY : submissions ? now + 4 * DAY : now - 7 * DAY),
      free_vote_enabled: true,
      free_vote_paused_at: null,
      // No prizes, so no sprints (docs/SPRINTS.md).
      sprints_enabled: false,
      last_chance_enabled: true,
      // The finale (0031): two days out in the bracket, on air at the finish.
      finale_at: current === 'bracket' ? iso(now + 2 * DAY) : current === 'complete' ? iso(now - 30 * 60e3) : null,
      finale_url: current === 'bracket' || current === 'complete' ? 'https://example.org/live' : null,
      shelter_goal_cents: 500000,
    }

    const totalsFor = (roundSeq, ids) => ids.map((eid, i) => ({
      entry_id: eid,
      votes: (Math.round(rand(roundSeq * 100 + i) * (roundSeq === 1 ? 400 : 150)) + 5) * voteScale,
    }))

    const rounds = []
    const matchups = []
    const totals = []
    const r1 = {
      id: id('r1', 1), contest_id: contest.id, seq: 1, kind: 'open',
      status: submissions ? 'pending' : current === 'open' || lastChance ? 'open' : 'resolved',
      opens_at: iso(coming ? now + 12 * DAY : submissions ? now + 4 * DAY : now - 5 * DAY),
      closes_at: iso(coming ? now + 19 * DAY : submissions ? now + 11 * DAY : current === 'open' ? now + 2 * DAY + 5 * HOUR : lastChance ? now - 2 * HOUR : now - 3 * DAY),
      // Last Chance (0032): the Open Round's overtime, for places 16 to 20.
      overtime_closes_at: lastChance ? iso(now + 20 * HOUR) : null,
      resolved_at: current === 'open' || lastChance || submissions ? null : iso(now - 3 * DAY + 600e3),
    }
    rounds.push(r1)
    if (!submissions) {
      for (const t of totalsFor(1, entries.map((e) => e.id))) totals.push({ round_id: r1.id, ...t })
      if (data === 'worst') {
        for (const [i, v] of Object.entries(WORST_VOTES)) {
          const t = totals.find((x) => x.entry_id === entries[i].id)
          if (t) t.votes = v * voteScale
        }
      }
    }

    if (current === 'bracket' || current === 'complete') {
      const ranked = [...entries].sort((a, b) =>
        (totals.find((t) => t.entry_id === b.id)?.votes || 0) - (totals.find((t) => t.entry_id === a.id)?.votes || 0))
      ranked.slice(0, 16).forEach((e, i) => { e.seed = i + 1 })
      const order = [1, 16, 8, 9, 4, 13, 5, 12, 2, 15, 7, 10, 3, 14, 6, 11]
      let field = order.map((s) => ranked[s - 1])
      const lastSeq = current === 'complete' ? 5 : stage
      for (let seq = 2; seq <= lastSeq; seq++) {
        const open = current === 'bracket' && seq === lastSeq
        const r = {
          id: id('r1', seq), contest_id: contest.id, seq, kind: 'bracket', status: open ? 'open' : 'resolved',
          opens_at: iso(now - (lastSeq - seq + 1) * 2 * DAY), closes_at: iso(open ? now + (closing ? closing * 60e3 : 20 * HOUR) : now - (lastSeq - seq) * 2 * DAY - HOUR),
          // Finished an hour ago at the latest, so the newest results are news (lib/reveal.js).
          resolved_at: open ? null : iso(now - (lastSeq - seq) * 2 * DAY - HOUR + 600e3),
        }
        rounds.push(r)
        const next = []
        for (let s = 0; s < field.length / 2; s++) {
          const a = field[s * 2]
          const b = field[s * 2 + 1]
          let [ta, tb] = totalsFor(seq * 10 + s, [a.id, b.id])
          // The live round reads like a real one: the better seed leads every
          // matchup but one, so "Upset alert" means something. Finished
          // rounds keep their story (a No. 16 seed takes the crown).
          if (open) {
            const favoriteIsA = (a.seed ?? 99) < (b.seed ?? 99)
            const aShouldLead = s === 5 ? !favoriteIsA : favoriteIsA
            if (ta.votes >= tb.votes !== aShouldLead) [ta, tb] = [{ ...ta, votes: tb.votes }, { ...tb, votes: ta.votes }]
            if (ta.votes === tb.votes) ta = { ...ta, votes: ta.votes + (aShouldLead ? 7 : -7) }
          }
          totals.push({ round_id: r.id, ...ta }, { round_id: r.id, ...tb })
          const winner = open ? null : ta.votes >= tb.votes ? a : b
          matchups.push({ id: id('m1', seq * 100 + s), round_id: r.id, slot: s, entry_a_id: a.id, entry_b_id: b.id, winner_entry_id: winner?.id || null })
          if (winner) next.push(winner)
        }
        field = next
      }
    }

    if (fresh && current === 'bracket') {
      const open = rounds.find((r) => r.status === 'open')
      for (const t of totals) if (t.round_id === open?.id) t.votes = 0
    }

    // Toy purchases (mockPay) land on the live totals and the feed.
    for (const p of paid) {
      const t = totals.find((t) => t.round_id === p.round_id && t.entry_id === p.entry_id)
      if (t) t.votes += p.votes
      else totals.push({ round_id: p.round_id, entry_id: p.entry_id, votes: p.votes })
    }

    const live = totals.filter((t) => rounds.find((r) => r.id === t.round_id)?.status === 'open')
    // The last day's votes in open rounds (0027): a few pets surging, so the
    // board shows climbers; everyone else ticking along.
    const order = new Map(entries.map((e, i) => [e.id, i]))
    const momentum = live.map((t) => ({ round_id: t.round_id, entry_id: t.entry_id, votes_24h: Math.round(t.votes * (order.get(t.entry_id) % 5 === 2 ? 0.2 : 0.04)) }))
    // Votes hour by hour (0040) in every bracket round that has opened: each
    // pet's total spread over the round's hours, busier in the evening and
    // with its own late or early push, so the race chart has lead changes.
    const hourly = []
    for (const r of rounds.filter((x) => x.kind === 'bracket' && x.status !== 'pending' && x.opens_at)) {
      const from = Math.floor(new Date(r.opens_at).getTime() / HOUR) * HOUR
      const to = Math.min(now, new Date(r.closes_at).getTime())
      const hours = Math.max(1, Math.ceil((to - from) / HOUR))
      for (const t of totals.filter((x) => x.round_id === r.id && x.votes > 0)) {
        const k = order.get(t.entry_id) || 0
        const w = Array.from({ length: hours }, (_, h) => {
          const day = 1 + 0.9 * Math.sin(((h + k * 3) / 24) * 2 * Math.PI)
          const push = k % 2 ? (h / hours) ** 2 : (1 - h / hours) ** 2
          return ((h * 7 + k * 13) % 5 === 0 ? 0 : day) + 2.2 * push
        })
        const sum = w.reduce((n, x) => n + x, 0) || 1
        let left = t.votes
        w.forEach((x, h) => {
          const v = h === hours - 1 ? left : Math.min(left, Math.round((t.votes * x) / sum))
          left -= v
          if (v > 0) hourly.push({ round_id: r.id, entry_id: t.entry_id, hour: iso(from + h * HOUR), votes: v })
        })
      }
    }
    const gross = totals.reduce((n, t) => n + t.votes * 80, 0)
    const sprintRows = () => {
      const open = rounds.find((r) => r.status === 'open')
      if (!open || submissions || !contest.sprints_enabled) return { sprints: [], sprint_standings: [] }
      const base = { contest_id: contest.id, round_id: open.id, sponsor_name: data === 'worst' ? 'Northwoods Veterinary Clinic & Animal Hospital of Central Wisconsin' : 'Example Pet Supply', sponsor_url: 'https://example.org', cancelled_at: null }
      const ranked = live.filter((t) => t.round_id === open.id).slice().sort((x, y) => y.votes - x.votes)
      if (current === 'open') {
        const sp = { ...base, id: id('5f', 1), label: 'Tuesday night sprint', prize: data === 'worst' ? 'a $100 gift card and a free grooming session at Paws & Claws Spa' : 'a $50 gift card', starts_at: iso(now - HOUR), ends_at: iso(now + 2 * HOUR), settled_at: null, winner_entry_id: null, winner_votes: null }
        const top = [ranked[3], ranked[0], ranked[6]].filter(Boolean)
        return {
          sprints: [sp],
          sprint_standings: top.map((t, i) => ({ sprint_id: sp.id, entry_id: t.entry_id, votes: [140, 115, 90][i], place: i + 1 })),
        }
      }
      const done = { ...base, id: id('5f', 2), label: 'Sprint', prize: 'a bag of treats and a toy', starts_at: iso(now - 6 * HOUR), ends_at: iso(now - 3 * HOUR), settled_at: iso(now - 2.5 * HOUR), winner_entry_id: ranked[1]?.entry_id || null, winner_votes: 210 }
      const next = { ...base, id: id('5f', 3), label: 'Lunch hour sprint', prize: 'a $25 gift card', starts_at: iso(now + 20 * HOUR), ends_at: iso(now + 21 * HOUR), settled_at: null, winner_entry_id: null, winner_votes: null }
      return {
        sprints: [done, next],
        sprint_standings: done.winner_entry_id ? [{ sprint_id: done.id, entry_id: done.winner_entry_id, votes: 210, place: 1 }] : [],
      }
    }
    return {
      contests: [contest],
      rounds,
      entries,
      matchups,
      entry_round_totals: totals.map((t) => ({ ...t, amount_cents: t.votes * 80, free_votes: Math.round(t.votes * 0.08) })),
      entry_round_momentum: momentum,
      entry_round_hourly: hourly,
      // Sprints (0030): one running in the Open Round; in the bracket, last
      // night's settled and tomorrow's coming up.
      ...sprintRows(),
      // Last Chance's snapshot: places 1 to 20 when it started, 16 to 20 racing.
      last_chance_field: lastChance
        ? entries
          .map((e) => ({ id: e.id, votes: totals.find((t) => t.round_id === r1.id && t.entry_id === e.id)?.votes || 0 }))
          .sort((a, b) => b.votes - a.votes)
          .slice(0, contest.bracket_size + 4)
          .map((x, i) => ({ round_id: r1.id, entry_id: x.id, place: i + 1, pool: i + 1 >= contest.bracket_size }))
        : [],
      // Packs bought through owners' links (0029): a few pets whose owners share.
      entry_referrals: submissions
        ? []
        : entries.filter((_, i) => i % 3 === 0).map((e, i) => ({ entry_id: e.id, packs: 3 + (i % 5) * 2, votes: (3 + (i % 5) * 2) * 25 })),
      vote_packs: [
        ['starter', 'Starter', 5, 500, false], ['fan', 'Fan', 25, 2000, true], ['superfan', 'Superfan', 75, 5000, false],
        ['champion', 'Champion', 200, 10000, false], ['legend', 'Legend', 600, 25000, false],
      ].map(([slug, label, votes, cents, featured], i) => ({ id: id('a1', i + 1), contest_id: contest.id, slug, label, votes, cents, sort: i + 1, featured, active: true })),
      sponsor_matches: current === 'bracket'
        ? [{ id: id('b2', 1), contest_id: contest.id, starts_at: iso(now - HOUR), ends_at: iso(now + 2 * HOUR), ratio: 1, cap_cents: 50000, sponsor_name: 'Example Pet Supply', sponsor_url: 'https://example.org' }]
        : [],
      bonus_windows: current === 'open'
        ? [{ id: id('b1', 1), contest_id: contest.id, starts_at: iso(now - HOUR), ends_at: iso(now + HOUR), multiplier: 2, label: 'Double Vote Hour', sponsor_name: 'Example Pet Supply', sponsor_url: 'https://example.org' }]
        : [],
      shelters: [
        // The real partner, its page and its logo (web/public/moments-foster-care.jpg).
        { id: id('5e', 1), contest_id: contest.id, name: 'Moments Foster Care', url: 'https://www.facebook.com/p/Moments-Foster-Care-Inc-100064839574671/', logo_path: 'shelters/moments-foster-care.jpg', payout_weight: 1 },
      ],
      contest_stats: submissions
        ? [{ contest_id: contest.id, year: 2026, beneficiary_split_pct: 50, entries: entries.length, votes: 0, gross_cents: 0, shelter_cents: 0 }]
        : [{ contest_id: contest.id, year: 2026, beneficiary_split_pct: 50, entries: entries.length, votes: totals.reduce((n, t) => n + t.votes, 0), gross_cents: gross, shelter_cents: Math.round(gross * 0.5), match_cents: current === 'bracket' ? 12500 : 0 }],
      recent_activity: [
        ...paid.slice().reverse().map((p) => ({ round_id: p.round_id, entry_id: p.entry_id, votes: p.votes, bonus_multiplier: p.multiplier, confirmed_at: p.confirmed_at, cheer: p.cheer || null, cheer_name: p.cheer_name || null })),
        ...live.filter((t) => t.votes > 0).slice(0, 10).map((t, i) => ({ round_id: t.round_id, entry_id: t.entry_id, votes: 25, bonus_multiplier: 1, confirmed_at: iso(now - (i + 1) * 7 * 60e3), ...sampleCheer(i) })),
      ],
      // Cheers (0033): a few on every other pet, and any the toy checkout took.
      entry_cheers: submissions
        ? []
        : [
          ...paid.filter((p) => p.cheer).reverse().map((p) => ({ cheer_id: `${p.id}-cheer`, round_id: p.round_id, entry_id: p.entry_id, cheer: p.cheer, cheer_name: p.cheer_name || null, votes: p.votes, confirmed_at: p.confirmed_at })),
          ...entries.flatMap((e, i) => (i % 2 ? [] : [0, 1, 2].slice(0, 1 + (i % 3)).map((k) => ({
            cheer_id: `c-${e.id}-${k}`, round_id: r1.id, entry_id: e.id, ...sampleCheer(i + k * 3), votes: [25, 75, 5][k], confirmed_at: iso(now - (k + 1) * (i + 2) * 41 * 60e3),
          })))),
        ].filter((x) => x.cheer),
      side_awards: current === 'bracket' || current === 'complete'
        ? ['dog', 'cat', 'other'].map((sp) => {
          const best = entries.filter((e) => e.species === sp)
            .map((e) => ({ e, v: totals.find((t) => t.round_id === r1.id && t.entry_id === e.id)?.votes || 0 }))
            .sort((a, b) => b.v - a.v)[0]
          return { contest_id: contest.id, species: sp, entry_id: best.e.id, pet_name: best.e.pet_name, votes: best.v }
        })
        : [],
    }
  }

  // The toy checkout: an intent with no Stripe behind it, "paid" by mockPay,
  // so the whole flow through the thank-you screen can be walked. The front
  // end only takes this path with VITE_MOCK_CHECKOUT=true.
  function createCheckout(b) {
    const s = state()
    const pack = s.vote_packs.find((p) => p.slug === b.pack_slug)
    const entry = s.entries.find((e) => e.id === b.entry_id)
    const round = s.rounds.find((r) => r.id === b.round_id)
    if (!pack || !entry || !round) return { status: 400, body: { error: 'Choose a pack and a pet.' } }
    if (round.status !== 'open') return { status: 409, body: { error: 'Voting is closed for this round.' } }
    const t = Date.now()
    if (round.overtime_closes_at && t >= new Date(round.closes_at).getTime() && !s.last_chance_field.some((f) => f.entry_id === entry.id && f.pool)) {
      return { status: 409, body: { error: 'Voting has closed for this pet. Only the Last Chance pets can still get votes.' } }
    }
    const bonus = s.bonus_windows.find((w) => new Date(w.starts_at).getTime() <= t && t < new Date(w.ends_at).getTime())
    const multiplier = bonus ? bonus.multiplier : 1
    const pid = `pi_mock_${intents.size + 1}`
    // A cheer rides along, as the real checkout keeps it (0033).
    const cheer = ['go', 'paws', 'cutest', 'love', 'champion', 'shelters'].includes(b.cheer) ? b.cheer : null
    intents.set(pid, { id: pid, round_id: round.id, entry_id: entry.id, votes: pack.votes * multiplier, cents: pack.cents, multiplier, cheer, cheer_name: cheer ? b.cheer_name || null : null })
    return { body: { mock: true, id: pid, votes: pack.votes * multiplier, cents: pack.cents, multiplier, pet_name: entry.pet_name, client_secret: null } }
  }
  function mockPay(b) {
    const i = intents.get(b.id)
    if (!i) return { status: 404, body: { error: 'No such checkout.' } }
    if (!paid.some((p) => p.id === i.id)) paid.push({ ...i, confirmed_at: iso(Date.now()) })
    return { body: { ok: true, paid_at: iso(Date.now()) } }
  }

  // The toy free vote: enough to walk the sheet's steps by hand or in a test.
  function freeVote(b) {
    const masked = (e) => `${e[0]}•••@${e.split('@')[1]}`
    const token = () => `mock${Math.random().toString(36).slice(2)}${'x'.repeat(40)}`.slice(0, 44)
    if (b.action === 'request') {
      if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(b.email || '')) return { status: 400, body: { error: 'Please enter a valid email address.' } }
      const cid = id('fc', challenges.size + 1)
      challenges.set(cid, b.email)
      return { body: { challenge_id: cid, masked_email: masked(b.email), expires_at: iso(Date.now() + 15 * 60e3) } }
    }
    if (b.action === 'verify') {
      const email = challenges.get(b.challenge_id) || 'link@example.com'
      if (b.kind === 'code' && b.code !== '123456') return { body: { outcome: 'wrong', message: "That code doesn't match. 4 tries left." } }
      const t = token()
      devices.set(t, { email, voted: b.kind !== 'reminder' })
      return { body: { outcome: b.kind === 'reminder' ? 'verified' : 'cast', masked_email: masked(email), device_token: t, votes: 412 } }
    }
    const d = devices.get(b.device_token)
    if (b.action === 'status') return { body: d ? { known: true, masked_email: masked(d.email), voted_today: d.voted, next_vote_at: iso(Date.now() + 6 * HOUR) } : { known: false } }
    if (b.action === 'cast') {
      if (!d) return { body: { outcome: 'unknown_device', message: 'Confirm your email address to vote free.' } }
      if (d.voted) return { body: { outcome: 'already_voted', masked_email: masked(d.email) } }
      d.voted = true
      return { body: { outcome: 'cast', masked_email: masked(d.email), votes: 413 } }
    }
    return { body: { ok: true } }
  }

  // The owner's link: a goal, an opt-out. Nothing to check here; it says yes.
  const links = (b) => ({ body: b.action === 'goal' ? { ok: true, goal: b.goal } : { ok: true } })

  // The demo takes an entry too, so the "you're in" screen can be seen. It
  // goes nowhere: a pending entry is private until an editor approves it.
  const submitEntry = () => ({ body: { ok: true, status: 'pending' } })
  const functions = { 'create-checkout': createCheckout, 'mock-pay': mockPay, 'free-vote': freeVote, links, 'submit-entry': submitEntry }

  return {
    get phase() {
      return current
    },
    setPhase(next) {
      if (PHASES.includes(next)) current = next
      return current
    },
    setClosing(minutes) {
      closing = Math.max(0, Number(minutes) || 0)
      return closing
    },
    setStage(seq) {
      stage = Math.min(5, Math.max(2, Math.round(Number(seq)) || 2))
      return stage
    },
    setFresh(on) {
      fresh = Boolean(on)
      return fresh
    },
    get dataset() {
      return data
    },
    setDataset(next) {
      if (DATASETS.includes(next)) data = next
      return data
    },
    state,
    // A table's rows, filtered the way PostgREST would; null for an unknown table.
    table(name, params) {
      const data = state()[name]
      return data ? query(data, params) : null
    },
    // An edge function's answer: { status?, body }, or null for one the mock lacks.
    call(name, body) {
      const fn = functions[name]
      return fn ? fn(body || {}) : null
    },
  }
}
