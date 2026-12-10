// Telling the newsroom's adopt tool which pet a reader tapped.
//
// The adoption page holds the tool in a plain iframe, so a link to that page
// cannot say which pet to open. The tool is served from this app's own
// origin, though, and on the newsroom's site both sit in iframes under the
// same top-level site: they share storage and a BroadcastChannel. The card
// leaves the pet's id for two minutes and answers the tool when it says it
// is ready; the tool opens that pet. Where the two do not share storage (this
// app opened at its own address, a browser that blocks it), nothing is found
// and the adoption page opens as it always has. The id is an Adopt-a-Pet
// listing number: nothing about the reader.

export const HANDOFF_KEY = 'wpr-adopt-open'
export const HANDOFF_CHANNEL = 'wpr-adopt'
export const HANDOFF_MS = 120000

export const handoffId = (pet) => (/^aap-\d{1,12}$/.test(pet?.id || '') ? pet.id : null)

let channel = null
let pending = null

export function handOff(pet, now = Date.now()) {
  const id = handoffId(pet)
  if (!id) return false
  try {
    localStorage.setItem(HANDOFF_KEY, JSON.stringify({ id, at: now }))
  } catch {
    // Storage blocked: the channel may still reach the tool.
  }
  pending = { id, at: now }
  try {
    if (!channel && typeof BroadcastChannel !== 'undefined') {
      channel = new BroadcastChannel(HANDOFF_CHANNEL)
      channel.onmessage = (e) => {
        if (e.data?.type === 'ready' && pending && Date.now() - pending.at < HANDOFF_MS) {
          channel.postMessage({ type: 'open', id: pending.id })
          pending = null
        }
      }
    }
  } catch {
    // No channel here.
  }
  return true
}
