// "Did you mean gmail.com?" The approval email carries an owner's share
// links and goal link, so a mistyped address strands the entry. This only
// ever suggests: the form never changes or refuses an address on its say-so.
const DOMAINS = [
  'gmail.com', 'yahoo.com', 'hotmail.com', 'outlook.com', 'icloud.com', 'aol.com', 'live.com', 'msn.com', 'me.com',
  'comcast.net', 'att.net', 'sbcglobal.net', 'verizon.net', 'charter.net', 'spectrum.net', 'frontier.com', 'tds.net',
  'protonmail.com', 'proton.me', 'ymail.com',
]
// Real hosts a letter or two from a bigger one: never "corrected".
const REAL = new Set(['mail.com', 'email.com', 'gmx.com', 'mac.com', 'aim.com', 'live.ca', 'yahoo.ca'])
// Endings typed by a slipping thumb. Only these: `.co` and `.cm` are real
// country domains, so they are corrected only when the rest names a known host.
const TLD_SLIPS = { con: 'com', cmo: 'com', ocm: 'com', vom: 'com', xom: 'com', comm: 'com', coom: 'com', ent: 'net', nte: 'net', met: 'net', ogr: 'org', orgg: 'org' }

// Edit distance where swapping two neighbouring letters counts as one.
function distance(a, b) {
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)])
  for (let j = 1; j <= b.length; j++) d[0][j] = j
  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + cost)
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1)
    }
  }
  return d[a.length][b.length]
}

// The address with its domain corrected, or null when it looks fine (or is
// not yet an address at all).
export function suggestEmail(address) {
  const text = String(address || '').trim()
  const at = text.lastIndexOf('@')
  if (at < 1 || /\s/.test(text)) return null
  const local = text.slice(0, at)
  const domain = text.slice(at + 1).toLowerCase()
  if (!domain.includes('.') || domain.length < 4 || DOMAINS.includes(domain) || REAL.has(domain)) return null

  let best = null
  let bestGap = 3
  for (const known of DOMAINS) {
    const gap = distance(domain, known)
    if (gap < bestGap) {
      best = known
      bestGap = gap
    }
  }
  // Two slips are believable in a long name, one in a short one (me.com,
  // msn.com and tds.net sit a letter or two from real small domains).
  if (best && bestGap <= (best.length >= 9 ? 2 : 1)) return `${local}@${best}`

  // An unknown host with a slipped ending: someone@ourclinic.con.
  const dot = domain.lastIndexOf('.')
  const fixed = TLD_SLIPS[domain.slice(dot + 1)]
  return fixed ? `${local}@${domain.slice(0, dot + 1)}${fixed}` : null
}
