import { useEffect, useState } from 'react'

// A matchup's lead changing hands while the reader watches: the id of the
// pet that just went in front, for a few seconds, then null again.
// `key` names the matchup, so a card that is handed a different one starts
// over. Nothing on the first counts to arrive (`total` was zero before
// them), and nothing when `on` is false (a round not taking votes).
export function useLeadChange(key, leaderId, total, on = true, ms = 9000) {
  const [seen, setSeen] = useState({ key, leaderId, total })
  const [flash, setFlash] = useState(null)
  if (seen.key !== key || seen.leaderId !== leaderId || seen.total !== total) {
    setSeen({ key, leaderId, total })
    const flipped = on && seen.key === key && seen.total > 0 && seen.leaderId && leaderId && seen.leaderId !== leaderId
    if (flipped) setFlash({ leaderId, n: (flash?.n || 0) + 1 })
    else if (seen.key !== key && flash) setFlash(null)
  }
  useEffect(() => {
    if (!flash) return undefined
    const t = setTimeout(() => setFlash(null), ms)
    return () => clearTimeout(t)
  }, [flash, ms])
  return flash?.leaderId || null
}

// Whether a pet's count just rose while the reader watched, and by how
// much. Nothing on the first counts to arrive (the card's total, `base`,
// was zero before them), on a different pet, or when `on` is false.
export function voteRise(seen, next, on = true) {
  if (!on || seen.key !== next.key || !(seen.base > 0)) return 0
  return Math.max(0, next.value - seen.value)
}

// A pack landing on a live card: { n, k } for a moment, then null. `k`
// changes with every landing, so the animation restarts.
export function useVoteBump(key, value, base, on = true, ms = 1900) {
  const [seen, setSeen] = useState({ key, value, base })
  const [bump, setBump] = useState(null)
  if (seen.key !== key || seen.value !== value || seen.base !== base) {
    const n = voteRise(seen, { key, value }, on)
    setSeen({ key, value, base })
    if (n > 0) setBump({ n, k: (bump?.k || 0) + 1 })
    else if (seen.key !== key && bump) setBump(null)
  }
  useEffect(() => {
    if (!bump) return undefined
    const t = setTimeout(() => setBump(null), ms)
    return () => clearTimeout(t)
  }, [bump, ms])
  return bump
}
