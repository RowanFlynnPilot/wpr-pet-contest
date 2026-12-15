// The words that go with each Social desk image, written from the same facts
// the image was drawn from. Pure: no DOM, no network.
//
// The caption-writer rules, applied:
//   * the hook is the first line and fits the platform's fold (Facebook shows
//     about 80 characters before "See more", Instagram about 125);
//   * one call to action, matched to the post's job;
//   * links where they are clickable (Facebook, X, Threads); "link in bio" on
//     Instagram, where they are not; a few local hashtags on Instagram only.
// And the contest's own: vote packs are never donations, totals reset every
// round, nothing names an owner, nothing invents urgency.
import { poolPlaces, qualifyLine } from '../qualify.js'
import { NEWSROOM } from '../../config.js'
import { apCount, apDate, apDateTime, apTime, capFirst, fmtInt, fmtMoney, period, plural } from '../format.js'
import { sprintTitle, sprintWhen } from '../sprints.js'
import { isUpset } from '../rank.js'

export const FOLD = { facebook: 80, instagram: 125 }
// The newsroom's places as hashtags: "#Wausau #MarathonCounty #Wisconsin".
const tag = (s) => `#${String(s).replace(/^the /i, '').replace(/[^A-Za-z0-9]/g, '')}`
const TAGS = (NEWSROOM.hashtags || [NEWSROOM.city, NEWSROOM.region, NEWSROOM.state]).map(tag).join(' ')

const petName = (s) => s?.entry?.pet_name || 'TBD'
const seeded = (s) => (s?.seed != null ? `No. ${s.seed} ${petName(s)}` : petName(s))
const score = (a, b) => `${fmtInt(a)}–${fmtInt(b)}`

export function joinNames(names) {
  const list = names.filter(Boolean)
  if (list.length <= 1) return list[0] || ''
  return `${list.slice(0, -1).join(', ')} and ${list[list.length - 1]}`
}

// The launch posts' shared line: what the money does, never "donation".
// AP: a sentence never starts with a figure, so 50% reads "Half".
const shareLine = (o, who) => {
  const pct = Number(o.splitPct) || 0
  return pct === 50 ? `Half of every vote pack goes to ${who}.` : pct ? `Every vote pack sends ${pct}% to ${who}.` : `A share of every vote pack goes to ${who}.`
}

// card.meta -> { hook, body, cta, path } for one post.
const WRITERS = {
  announce({ o, opensAt, who }) {
    return {
      hook: `Is your pet the cutest in ${NEWSROOM.region}? Entries for ${o.contestName} open ${apDate(opensAt)}.`,
      body: `Enter free with one photo. Readers vote with vote packs, and ${shareLine(o, who).replace(/^./, (c) => c.toLowerCase())} Vote packs are not donations.`,
      cta: 'The details:',
      path: 'rules',
    }
  },

  // One caption for the three-card carousel, whichever card it rides on.
  how({ o, who }) {
    return {
      hook: `How ${o.contestName} works: enter free, vote with vote packs, then a ${o.bracketSize}-pet bracket.`,
      body: `Every pet starts in one open round. The top ${o.bracketSize} go head to head, and vote totals reset every round. ${shareLine(o, who)}`,
      cta: 'The rules:',
      path: 'rules',
    }
  },

  countdown({ o, opensAt, cd }) {
    return {
      // AP: a sentence never starts with a number.
      hook: cd.days > 1 ? `Entries for ${o.contestName} open in ${apCount(cd.days, 'day')}.` : period(`Entries open ${cd.days === 1 ? 'tomorrow' : 'today'} for ${o.contestName}: ${apDateTime(opensAt)}`),
      body: 'Get your best photo ready: one pet, face in the light, no people in the frame. Entering is free.',
      cta: 'Get ready:',
      path: '',
    }
  },

  entriesOpen({ o, closesAt }) {
    return {
      hook: `Entries are open: enter your pet in ${o.contestName}, free.`,
      body: `${period(`One photo, a name and a town, until ${apDateTime(closesAt)}`)} An editor checks every entry before it goes live.`,
      cta: 'Enter here:',
      path: 'enter',
    }
  },

  entriesSoFar({ count, closesAt }) {
    return {
      hook: `So far, ${apCount(count, 'pet')} ${count === 1 ? 'is' : 'are'} in.`,
      body: `${period(`Enter yours by ${apDateTime(closesAt)}`)} It's free, with one photo.`,
      cta: 'Enter here:',
      path: 'enter',
    }
  },

  fieldSet({ o, count, votingAt }) {
    return {
      hook: `The field is set: ${apCount(count, 'pet')}.`,
      body: `${votingAt ? `The Open Round opens ${apDateTime(votingAt)}, and the` : 'The'} top ${o.bracketSize} make the bracket. Vote totals reset every round.`,
      cta: 'Meet them:',
      path: 'gallery',
    }
  },

  lastCall({ closesAt, lastDay }) {
    return {
      hook: period(`${lastDay ? 'Last day to enter' : 'Two days left to enter'}: entries close ${apDateTime(closesAt)}`),
      body: 'Entering is free, with one photo. An editor checks every entry before it goes live.',
      cta: 'Enter here:',
      path: 'enter',
    }
  },

  sprint({ sprint, state, top }) {
    const leader = top?.[0]
    if (state === 'live') {
      return {
        hook: `The ${sprintTitle(sprint).toLowerCase() === 'sprint' ? 'sprint' : sprintTitle(sprint)} is on: the most votes by ${apTime(sprint.ends_at)} wins ${sprint.prize}.`,
        body: `${leader ? `${petName(leader)} leads with ${plural(leader.votes, 'vote')}. ` : ''}The prize is from ${sprint.sponsor_name}, and sprint votes count toward the round like any other.`,
        cta: 'Vote now:',
        path: 'gallery',
      }
    }
    return {
      hook: `Sprint: the most votes from ${sprintWhen(sprint)} wins ${sprint.prize}.`,
      body: `The prize is from ${sprint.sponsor_name}. Sprint votes count toward the round like any other, so pick your pet and mark the time.`,
      cta: 'Pick your pet:',
      path: 'gallery',
    }
  },

  sprintWinner({ sprint, winner }) {
    return {
      hook: `${petName(winner)} won the ${sprintTitle(sprint).toLowerCase() === 'sprint' ? 'sprint' : sprintTitle(sprint)} and ${sprint.prize}!`,
      body: `${plural(winner.votes, 'vote')}, ${sprintWhen(sprint)}. Thank you to ${sprint.sponsor_name} and to everyone who voted.`,
      cta: `See ${petName(winner)}:`,
      path: `pet/${winner.entry.id}`,
    }
  },

  lastchance({ rows, closesAt, o }) {
    const leader = rows[0]
    if (!leader) return null
    return {
      hook: `Last Chance: ${apCount(rows.length, 'pet')} race for the last spot in the bracket.`,
      body: `${petName(leader)} leads with ${plural(leader.votes, 'vote')}. Open Round votes carry over, the most votes takes seed ${o.bracketSize}, and voting closes ${apDateTime(closesAt)}.`,
      cta: 'Vote:',
      path: 'gallery',
    }
  },

  finale({ at, finalists }) {
    return {
      hook: `The champion is revealed live ${apDateTime(at)}.`,
      body: finalists ? `It's ${seeded(finalists[0])} against ${seeded(finalists[1])} in the Championship. Totals reset for the final, so it's anyone's.` : 'The Championship decides it, and every total starts at zero.',
      cta: 'The countdown and where to watch:',
      path: '',
    }
  },

  upset({ u, round, label }) {
    return {
      hook: `Upset alert: ${seeded(u.lead)} leads ${seeded(u.trail)} by ${plural(u.gap, 'vote')}.`,
      body: `Both started the ${label} at zero. The pet with more votes when it closes ${apDateTime(round.closes_at)} moves on, and a tie goes to the better seed.`,
      cta: 'Pick a side:',
      path: 'bracket',
    }
  },

  closing({ c, round }) {
    return {
      hook: period(`${c.headline}: ${c.line.replace(/^T/, 't').replace(/\u00a0/g, ' ')}`),
      body: `${c.fact ? `${period(c.fact.replace(/\u00a0/g, ' '))} ` : ''}Results come shortly after the close.`,
      cta: 'Vote:',
      path: round.seq === 1 ? 'gallery' : 'bracket',
    }
  },

  hour({ h }) {
    const when = h.live ? `is on now, ${h.until.replace(/^U/, 'u').replace(/\u00a0/g, ' ')}` : `is ${h.time} ${h.day}`
    const tail = h.kind === 'match' ? 'The match goes to the shelters and adds no votes.' : h.sponsor ? `Presented by ${h.sponsor}.` : ''
    return {
      hook: period(`${h.title} ${when}`),
      body: `${h.line}. ${tail}`.trim(),
      cta: 'Vote:',
      path: 'gallery',
    }
  },

  numbers({ n, o }) {
    const list = n.figures.map((f) => `${f.big} ${f.label}`)
    return {
      hook: `${o.contestName}${n.final ? '' : ', so far'}: ${joinNames(list)}.`,
      body: `${shareLine(o, joinNames(o.shelterNames || []) || 'local animal shelters')} Thank you for voting.`,
      cta: n.final ? 'See the results:' : 'Vote:',
      path: n.final ? 'results' : 'gallery',
    }
  },

  spotlight({ entry, lines, o }) {
    const from = entry.town ? ` of ${entry.town}` : ''
    return {
      hook: `Meet ${entry.pet_name}${from}, one of the pets in ${o.contestName}.`,
      body: lines.length ? `${lines.map((l) => period(l)).join(' ')}` : '',
      cta: o.voting ? `Vote for ${entry.pet_name}:` : `See ${entry.pet_name}:`,
      path: `pet/${entry.id}`,
    }
  },

  bracket({ tree }) {
    const left = tree.cols.flatMap((c) => c.slots).filter((s) => s.state === 'in').length
    return {
      hook: tree.done ? 'The whole bracket, start to finish.' : tree.label ? `The bracket, with the ${tree.label} underway: ${plural(left, 'pet')} still in.` : 'The bracket is set.',
      body: tree.done ? 'Thank you for voting.' : 'Every matchup starts at zero, and the pet with more votes moves on. A tie goes to the better seed.',
      cta: tree.done ? 'See the results:' : 'See the bracket:',
      path: tree.done ? 'results' : 'bracket',
    }
  },

  climbers({ rows, round, o }) {
    const top = rows[0]
    return {
      hook: `${petName(top)} is up ${plural(top.up, 'place')} since yesterday, to No. ${top.rank} in the Open Round.`,
      body: `${qualifyLine(o.bracketSize, o.lastChanceOn, { when: `when voting closes ${apDateTime(round.closes_at)}` })}.`,
      cta: 'Vote for your favorite:',
      path: 'gallery',
    }
  },

  towns({ t, o }) {
    const top = t.rows.slice(0, 3).map((r) => `${r.town} (${r.count})`)
    return {
      hook: `${capFirst(apCount(t.pets, 'pet'))} from ${apCount(t.towns, 'town')} are in ${o.contestName}.`,
      body: `The most so far: ${joinNames(top)}.`,
      cta: o.voting ? 'Vote for your town’s pets:' : 'Meet them:',
      path: 'gallery',
    }
  },

  freeVote({ closesAt }) {
    return {
      hook: 'Have you used today’s free vote?',
      body: `${period(`Every reader gets one free vote a day, confirmed by email, until voting closes ${apDateTime(closesAt)}`)} No purchase needed.`,
      cta: 'Vote:',
      path: 'gallery',
    }
  },

  // Before the first vote: no leader to name.
  votingOpen({ count, round, o }) {
    return {
      hook: `Voting is open: ${apCount(count, 'pet')}, all starting at zero.`,
      body: `${qualifyLine(o.bracketSize, o.lastChanceOn, { when: `when voting closes ${apDateTime(round.closes_at)}` })}. Totals reset every round, so the bracket is anyone's.`,
      cta: 'Vote for your favorite:',
      path: 'gallery',
    }
  },

  leaderboard({ ranked, round, final, o }) {
    const top = ranked[0]
    if (!top) return null
    if (final) {
      return {
        hook: `The Open Round is over, and ${petName(top)} finished first.`,
        body: `The top ${o.bracketSize} move on to the head-to-head bracket, where every total starts back at zero.`,
        cta: 'See the bracket:',
        path: 'bracket',
      }
    }
    return {
      hook: `${petName(top)} leads the Open Round with ${plural(top.votes, 'vote')}.`,
      body: `${qualifyLine(o.bracketSize, o.lastChanceOn, { when: `when voting closes ${apDateTime(round.closes_at)}` })}. Totals reset every round, so the bracket is anyone's.`,
      cta: 'Vote for your favorite:',
      path: 'gallery',
    }
  },

  bubble({ rows, cut, round, o }) {
    const out = rows.find((r) => !r.inside)
    const lastIn = [...rows].reverse().find((r) => r.inside)
    if (!out) return null
    return {
      hook: `${petName(out)} is ${out.note}.`,
      body: `The top ${cut} when the Open Round closes ${apDateTime(round.closes_at)} make the bracket${o?.lastChanceOn ? `, and ${poolPlaces(o.bracketSize)} go to Last Chance for the last spot` : ''}.${lastIn ? ` ${petName(lastIn)} holds the last spot for now.` : ''}`,
      cta: 'Pick who gets in:',
      path: 'gallery',
    }
  },

  matchup({ st, round, label }) {
    const lead = st.leader === 'a' ? st.a : st.b
    const trail = st.leader === 'a' ? st.b : st.a
    if (round.status === 'pending') {
      return {
        hook: `${seeded(st.a)} vs. ${seeded(st.b)}: the ${label} starts ${apDateTime(round.opens_at)}.`,
        body: 'Both pets start at zero.',
        cta: 'See the bracket:',
        path: 'bracket',
      }
    }
    if (Boolean(st.a.entry) !== Boolean(st.b.entry)) {
      const present = st.a.entry ? st.a : st.b
      return {
        hook: `${petName(present)} advances in the ${label}: its opponent is out of the contest.`,
        body: '',
        cta: 'See the bracket:',
        path: 'bracket',
      }
    }
    if (st.winner) {
      const w = st.winner === st.a.id ? st.a : st.b
      const l = w === st.a ? st.b : st.a
      return {
        hook: `${petName(w)} beats ${petName(l)}, ${score(w.votes, l.votes)}.`,
        body: `That decides the ${label} matchup.`,
        cta: 'See the bracket:',
        path: 'bracket',
      }
    }
    const diff = lead.votes - trail.votes
    let hook
    if (st.tied) hook = `${petName(st.a)} and ${petName(st.b)} are tied at ${fmtInt(st.a.votes)}.`
    else if (isUpset(st)) hook = `Upset alert: ${seeded(lead)} leads ${seeded(trail)}.`
    else if (diff <= Math.max(10, lead.votes * 0.05)) hook = `${petName(lead)} and ${petName(trail)} are ${plural(diff, 'vote')} apart.`
    else hook = `${petName(lead)} leads ${petName(trail)} in the ${label}.`
    return {
      hook,
      body: `Both started the ${label} at zero, and the pet with more votes when it closes ${apDateTime(round.closes_at)} moves on.`,
      cta: 'Pick a side:',
      path: 'bracket',
    }
  },

  winner({ w, results }) {
    if (!w.opponent) {
      return { hook: `${petName(w)} is through to the ${results.nextLabel}.`, body: '', cta: 'See the bracket:', path: 'bracket' }
    }
    const upset = w.seed != null && w.opponentSeed != null && w.seed > w.opponentSeed
    return {
      hook: upset
        ? `No. ${w.seed} ${petName(w)} knocked out No. ${w.opponentSeed} ${w.opponent.pet_name}.`
        : `${petName(w)} is through to the ${results.nextLabel}.`,
      body: `${petName(w)} beat ${w.opponent.pet_name} in the ${results.label}, ${score(w.votes, w.opponentVotes)}. Totals reset for the ${results.nextLabel}, so it starts from zero.`,
      cta: 'See the bracket:',
      path: 'bracket',
    }
  },

  field({ results }) {
    const names = results.winners.map((w) => w.entry?.pet_name)
    return {
      hook: `The ${results.nextLabel} is set.`,
      body: `${joinNames(names)} ${names.length === 1 ? 'is' : 'are'} through. Every matchup starts at zero.`,
      cta: 'See the matchups:',
      path: 'bracket',
    }
  },

  champion({ c, o }) {
    const town = c.entry.town ? ` of ${c.entry.town}` : ''
    const raised = o.shelterCents > 0 ? ` Together, readers raised ${fmtMoney(o.shelterCents, { whole: true })} for ${joinNames(o.shelterNames || []) || 'local animal shelters'}.` : ''
    return {
      hook: `${petName(c)}${town} is the ${o.year} ${o.contestName}.`,
      body: `${c.opponent ? `${petName(c)} beat ${c.opponent.pet_name} in the Championship, ${score(c.votes, c.opponentVotes)}.` : ''}${raised} Thank you for voting.`.trim(),
      cta: 'See the final bracket:',
      path: 'results',
    }
  },

  milestone({ cents, exact, shelters, o }) {
    const money = fmtMoney(cents, { whole: true })
    const pct = Number(o.splitPct) || 0
    const who = joinNames(shelters.map((s) => s.name)) || 'local animal shelters'
    return {
      hook: `${cents < exact ? 'More than ' : ''}${money} raised for ${who}.`,
      body: `${pct ? `${pct}% of every vote pack` : 'A share of every vote pack'} goes to ${who}.`,
      cta: o.voting ? 'Vote for your favorite:' : 'See the results:',
      path: o.voting ? 'gallery' : 'results',
    }
  },
}

// { facebook, instagram, short } for a card, or null if it has no caption.
// `page`: the newsroom's own contest page, when it has one. A staff post
// then links there, whole, because that page frames the app and cannot open
// one pet or the bracket; without it the link goes into the app itself.
export function captionsFor(card, { publicUrl, page = null }) {
  const m = card?.meta
  const c = m && WRITERS[m.kind]?.(m)
  if (!c) return null
  const url = page ? String(page).replace(/#.*$/, '') : `${String(publicUrl || '').replace(/#.*$/, '')}#/${c.path}`
  const body = c.body || null
  const short = [c.hook, url].join(' ')
  return {
    hook: c.hook,
    facebook: [c.hook, body, `${c.cta} ${url}`].filter(Boolean).join('\n\n'),
    instagram: [c.hook, body, `${c.cta.replace(/:$/, '')}: link in bio.`, TAGS].filter(Boolean).join('\n\n'),
    // X counts any link as 23 characters; Threads allows 500.
    short: c.hook.length + 24 <= 280 ? short : `${c.hook.slice(0, 250)}… ${url}`,
  }
}
