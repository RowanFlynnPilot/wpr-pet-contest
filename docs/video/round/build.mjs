// The round results Reel: every matchup of a finished bracket round, its three
// headlines (closest finish, biggest upset, most votes) and the round that is
// now open. Built from the public results, like docs/video/openround.
//
//   node docs/video/round/build.mjs [--round 2]
//   node ~/.claude/skills/html-video/scripts/render.mjs docs/video/round/round-2.html \
//     --out docs/video/out/round-2-results.mp4 --small
//
// With --preview it makes the other end of a round: the matchups of the
// bracket round that is open (or staged next), each pet with how it got
// there, and no counts, since everyone starts at zero. It writes
// round-N-preview.html; render it to out/round-N-preview.mp4 so score.mjs
// finds its cue sheet.
//
//   node docs/video/round/build.mjs --preview [--round 4]
//
// Without --round it takes the latest resolved bracket round. Counts are the
// frozen round_results the site shows, so a Reel never disagrees with the
// page. The key is the public one the site ships: SUPABASE_ANON_KEY, or read
// from the live site's own bundle.
import { existsSync } from 'node:fs'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const HERE = dirname(fileURLToPath(import.meta.url))
const URL_BASE = process.env.SUPABASE_URL || 'https://btgkoaybngtmdanpjndp.supabase.co'
const SITE = process.env.CONTEST_SITE || 'https://rowanflynnpilot.github.io/wpr-pet-contest/'
const arg = (name) => {
  const i = process.argv.indexOf(`--${name}`)
  return i > 0 ? process.argv[i + 1] : null
}

// The site's public key, from its bundle: the entry script, then the chunks it names.
async function siteKey() {
  const html = await (await fetch(SITE)).text()
  const seen = new Set()
  const queue = [...html.matchAll(/assets\/[\w.-]+\.js/g)].map((m) => m[0])
  while (queue.length) {
    const file = queue.shift()
    if (seen.has(file)) continue
    seen.add(file)
    const js = await (await fetch(new URL(file, SITE))).text()
    const key = js.match(/sb_publishable_[\w-]+|eyJ[\w-]{20,}\.[\w-]{20,}\.[\w-]{20,}/)
    if (key && js.includes(URL_BASE)) return key[0]
    for (const m of js.matchAll(/[\w.-]+\.js/g)) queue.push(`assets/${m[0]}`)
    if (seen.size > 60) break
  }
  throw new Error('Set SUPABASE_ANON_KEY (the public anon key the site ships).')
}
const KEY = process.env.SUPABASE_ANON_KEY || (await siteKey())
const headers = { apikey: KEY, Authorization: `Bearer ${KEY}` }
async function rest(path) {
  const res = await fetch(`${URL_BASE}/rest/v1/${path}`, { headers })
  if (!res.ok) throw new Error(`${path.split('?')[0]}: ${res.status} ${await res.text()}`)
  return res.json()
}

// ---- AP style, Central time ----
const TZ = 'America/Chicago'
const AP_MONTH = ['Jan.', 'Feb.', 'March', 'April', 'May', 'June', 'July', 'Aug.', 'Sept.', 'Oct.', 'Nov.', 'Dec.']
function apWhen(iso) {
  const f = new Intl.DateTimeFormat('en-US', { timeZone: TZ, weekday: 'long', month: 'numeric', day: 'numeric', hour: 'numeric', minute: '2-digit', hour12: true })
  const o = Object.fromEntries(f.formatToParts(new Date(iso)).map((p) => [p.type, p.value]))
  const pm = o.dayPeriod === 'PM'
  const time = o.hour === '12' && o.minute === '00' ? (pm ? 'noon' : 'midnight') : `${o.hour}${o.minute === '00' ? '' : `:${o.minute}`} ${pm ? 'p.m.' : 'a.m.'}`
  return `${o.weekday}, ${AP_MONTH[Number(o.month) - 1]} ${o.day}, at ${time}`
}
const WORDS = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine']
const apNumber = (n) => (n < 10 ? WORDS[n] : n.toLocaleString('en-US'))
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1)
const plural = (n, word) => `${apNumber(n)} ${word}${n === 1 ? '' : word.endsWith('h') ? 'es' : 's'}`
const LABELS = { 16: 'Sweet 16', 8: 'Elite Eight', 4: 'Final Four', 2: 'Championship' }
const label = (pets) => LABELS[pets] || `Round of ${pets}`

// ---- The contest, the round, its matchups ----
const [contest] = await rest('contests?select=id,name,status,bracket_size&status=neq.draft&order=year.desc&limit=1')
const rounds = await rest(`rounds?select=id,seq,kind,status,closes_at&contest_id=eq.${contest.id}&order=seq`)
const want = Number(arg('round')) || null
const PREVIEW = process.argv.includes('--preview')
const bracket = rounds.filter((r) => r.kind === 'bracket')
const round = want
  ? rounds.find((r) => r.seq === want)
  : PREVIEW
    ? bracket.find((r) => r.status === 'open') || bracket.find((r) => r.status === 'pending')
    : bracket.filter((r) => r.status === 'resolved').at(-1)
if (PREVIEW) {
  if (!round || round.kind !== 'bracket' || round.status === 'resolved') throw new Error('A preview needs a bracket round that is open or staged next.')
} else if (!round || round.status !== 'resolved') throw new Error('That round has no final results yet: close it first.')
const next = rounds.find((r) => r.seq === round.seq + 1) || null
// A preview's counts are the round before's: how each pet got here.
const prev = rounds.find((r) => r.seq === round.seq - 1) || null
const tally = PREVIEW ? prev : round
const ids = [round.id, (PREVIEW ? prev : next)?.id].filter(Boolean).join(',')
const [matchups, totals, entries] = await Promise.all([
  rest(`matchups?select=round_id,slot,entry_a_id,entry_b_id,winner_entry_id&round_id=in.(${ids})&order=slot`),
  tally ? rest(`entry_round_totals?select=entry_id,votes&round_id=eq.${tally.id}`) : [],
  rest(`entries?select=id,pet_name,town,photo_path,seed&contest_id=eq.${contest.id}&seed=not.is.null`),
])
const byId = new Map(entries.map((e) => [e.id, e]))
const votes = new Map(totals.map((t) => [t.entry_id, t.votes]))

// ---- Photos, shared with the other Reels ----
const PHOTOS = join(HERE, '..', 'entrants', 'photos')
await mkdir(PHOTOS, { recursive: true })
async function photo(entry, width = 800) {
  const file = `${entry.id}-w${width}.jpg`
  if (!existsSync(join(PHOTOS, file))) {
    const clean = entry.photo_path.split('/').map(encodeURIComponent).join('/')
    let res = await fetch(`${URL_BASE}/storage/v1/render/image/public/pets/${clean}?width=${width}&resize=contain&quality=82`)
    if (!res.ok) res = await fetch(`${URL_BASE}/storage/v1/object/public/pets/${clean}`)
    if (!res.ok) throw new Error(`${entry.pet_name}: photo ${res.status}`)
    await writeFile(join(PHOTOS, file), Buffer.from(await res.arrayBuffer()))
  }
  return `../entrants/photos/${file}`
}
const pet = async (id) => {
  const e = byId.get(id)
  if (!e) throw new Error(`An entry in this round is no longer public (${id}).`)
  return { name: e.pet_name.trim(), seed: e.seed, town: (e.town || '').trim(), votes: votes.get(id) || 0, src: await photo(e) }
}
const config = JSON.parse(await readFile(join(HERE, '..', 'openround', 'openround.config.json'), 'utf8'))
const r2 = (n) => Math.round(n * 100) / 100
const BED_SECONDS = 38 // docs/video/audio/bed-round.mp3 (ElevenLabs, Dec. 9, 2026; not in git)

// ---- The preview: who meets whom, and how each got here ----
if (PREVIEW) {
  const before = matchups.filter((x) => prev && x.round_id === prev.id)
  const n = (v) => v.toLocaleString('en-US')
  const how = (id) => {
    if (!prev) return ''
    if (prev.kind !== 'bracket') return `made the bracket with ${n(votes.get(id) || 0)} Open Round votes`
    const m = before.find((x) => x.winner_entry_id === id)
    if (!m) return 'advanced'
    const other = byId.get(m.entry_a_id === id ? m.entry_b_id : m.entry_a_id)
    // An opponent no longer public was disqualified or withdrawn.
    if (!other) return 'advanced when its opponent left the contest'
    return `beat ${other.pet_name.trim()} ${n(votes.get(id) || 0)}⁠–⁠${n(votes.get(other.id) || 0)}` // word joiners: the score never breaks across lines
  }
  const games = []
  for (const m of matchups.filter((x) => x.round_id === round.id)) {
    if (!m.entry_a_id || !m.entry_b_id) throw new Error('A matchup in that round is not set yet: close the round before it first.')
    games.push({ a: { ...(await pet(m.entry_a_id)), how: how(m.entry_a_id) }, b: { ...(await pet(m.entry_b_id)), how: how(m.entry_b_id) } })
  }
  if (!games.length) throw new Error('No matchups in that round.')
  const open = round.status === 'open'
  const one = games.length === 1
  const left = one ? 'Two pets left.' : `${cap(plural(games.length * 2, 'pet'))} left.`
  const meets = one ? 'One matchup for the crown.' : `${cap(plural(games.length, 'matchup'))}.`
  const name = label(games.length * 2)
  const data = {
    mode: 'preview',
    contest: contest.name,
    url: config.contestUrl,
    label: name,
    open,
    line: `${left} ${meets} Every count starts at zero.`,
    games,
    headlines: [],
    next: { label: name, open, left, matchups: meets, closes: apWhen(round.closes_at), pairs: games },
  }
  const src = await readFile(join(HERE, 'round.src.html'), 'utf8')
  const file = `round-${round.seq}-preview.html`
  await writeFile(join(HERE, file), src.replace('__DATA__', () => JSON.stringify(data).replace(/</g, '\\u003c')))
  // The cue sheet, from the preview's timeline in round.src.html (PV); change both together.
  const COVER = 3.0, PER = 3.8, END = 5.6
  const T_END = COVER + games.length * PER
  const seconds = r2(T_END + END)
  await writeFile(join(HERE, `round-${round.seq}-preview.cues.json`), JSON.stringify({
    seconds,
    // The bed's tail, so its last chord still lands on the end card.
    bed: ['bed-round.mp3', r2(Math.max(0, BED_SECONDS - seconds)), 1],
    turns: [COVER, T_END].map(r2),
    cards: games.map((_, i) => r2(COVER + i * PER + 1.05)),
    cardGain: 0.5,
    pops: games.map((_, i) => r2(COVER + i * PER + 0.32)),
  }, null, 1))
  console.log(`${name} preview (${round.status}): ${games.length} matchups, closes ${data.next.closes}`)
  for (const g of games) console.log(`  (${g.a.seed}) ${g.a.name}, ${g.a.how}  vs  (${g.b.seed}) ${g.b.name}, ${g.b.how}`)
  console.log('wrote', file)
  process.exit(0)
}

const games = []
for (const m of matchups.filter((x) => x.round_id === round.id)) {
  const a = await pet(m.entry_a_id)
  const b = await pet(m.entry_b_id)
  if (!m.winner_entry_id) throw new Error('A matchup has no winner on record.')
  const won = m.winner_entry_id === m.entry_a_id ? 'a' : 'b'
  const w = won === 'a' ? a : b
  const l = won === 'a' ? b : a
  games.push({ a, b, won, margin: Math.abs(a.votes - b.votes), upset: w.seed > l.seed ? w.seed - l.seed : 0 })
}
if (!games.length) throw new Error('No matchups in that round.')

// The same three headlines as the site's results card (web/src/lib/reveal.js).
const winner = (g) => g[g.won]
const loser = (g) => g[g.won === 'a' ? 'b' : 'a']
const closest = [...games].sort((x, y) => x.margin - y.margin)[0]
const upset = [...games].filter((g) => g.upset).sort((x, y) => y.upset - x.upset)[0] || null
const most = games.flatMap((g) => [g.a, g.b]).sort((x, y) => y.votes - x.votes)[0]
const upsets = games.filter((g) => g.upset).length
const total = games.reduce((n, g) => n + g.a.votes + g.b.votes, 0)

const pets = games.length * 2
const nextPairs = []
for (const m of matchups.filter((x) => next && x.round_id === next.id)) {
  if (m.entry_a_id && m.entry_b_id) nextPairs.push({ a: await pet(m.entry_a_id), b: await pet(m.entry_b_id) })
}
const data = {
  contest: contest.name,
  url: config.contestUrl,
  label: label(pets),
  line: [cap(plural(games.length, 'matchup')), cap(upsets ? plural(upsets, 'upset') : 'no upsets'), `${total.toLocaleString('en-US')} votes`].join('. ') + '.',
  games,
  headlines: [
    { kicker: 'Closest finish', name: winner(closest).name, src: winner(closest).src, line: `beat ${loser(closest).name} by ${closest.margin.toLocaleString('en-US')} vote${closest.margin === 1 ? '' : 's'}` },
    upset && { kicker: 'Biggest upset', name: winner(upset).name, src: winner(upset).src, line: `No. ${winner(upset).seed} over No. ${loser(upset).seed} ${loser(upset).name}` },
    { kicker: 'Most votes', name: most.name, src: most.src, line: `${most.votes.toLocaleString('en-US')} votes` },
  ].filter(Boolean),
  next: next && nextPairs.length
    ? {
        label: label(nextPairs.length * 2),
        open: next.status === 'open',
        left: nextPairs.length === 1 ? 'Two pets left.' : `${cap(plural(nextPairs.length * 2, 'pet'))} left.`,
        matchups: nextPairs.length === 1 ? 'One matchup for the crown.' : `${cap(plural(nextPairs.length, 'matchup'))}.`,
        closes: apWhen(next.closes_at),
        pairs: nextPairs,
      }
    : null,
}

const src = await readFile(join(HERE, 'round.src.html'), 'utf8')
const file = `round-${round.seq}.html`
await writeFile(join(HERE, file), src.replace('__DATA__', () => JSON.stringify(data).replace(/</g, '\\u003c')))
// The sound's cue sheet for docs/video/score.mjs. These follow the timeline
// constants at the top of round.src.html's script; change both together.
const COVER = 3.0, PER = 2.9, LINES = data.headlines.length * 1.3 + 1.9, END = 5.6
const T_LINES = COVER + games.length * PER, T_END = T_LINES + LINES
const seconds = r2(T_END + END)
await writeFile(join(HERE, `round-${round.seq}.cues.json`), JSON.stringify({
  seconds,
  // Tempo-fitted (within 5%) so the bed's last chord lands on the end card; a longer round trims it.
  bed: ['bed-round.mp3', 0, Math.min(1.05, Math.max(0.95, BED_SECONDS / seconds))],
  turns: [COVER, T_LINES, T_END].map(r2),
  cards: games.map((_, i) => r2(COVER + i * PER + 1.72)),
  cardGain: 0.7,
  pops: [...games.map((_, i) => r2(COVER + i * PER + 0.32)), ...data.headlines.map((_, i) => r2(T_LINES + 0.75 + i * 1.3))],
}, null, 1))
console.log(`${data.label}: ${games.length} matchups, ${total} votes; next ${data.next ? `${data.next.label} (${next.status})` : 'none'}`)
for (const g of games) console.log(`  (${g.a.seed}) ${g.a.name} ${g.a.votes} - ${g.b.votes} ${g.b.name} (${g.b.seed})  -> ${winner(g).name}`)
console.log('wrote', file)
