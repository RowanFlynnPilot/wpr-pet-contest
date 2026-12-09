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
