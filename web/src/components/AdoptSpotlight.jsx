import { useEffect, useRef, useState } from 'react'
import { NEWSROOM } from '../config.js'
import { handOff } from '../lib/adoptHandoff.js'
import { track } from '../lib/analytics.js'
import { APP_BASE } from '../lib/env.js'
import { fmtInt } from '../lib/format.js'
import { roundLabel } from '../lib/rounds.js'
import { bigPhoto, petHref } from './AdoptButton.jsx'
import { useContest } from './ContestContext.jsx'
import { Arrow } from './Icons.jsx'

// A small string hash (FNV-1a), for a pick that needs no memory.
function hash(text) {
  let h = 0x811c9dc5
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i)
    h = Math.imul(h, 0x01000193)
  }
  return h >>> 0
}

// One adoptable pet per bracket round: the same pet for every reader, for
// the whole round. Each pet is scored against the round and the lowest score
// is featured, so the pick does not move when other pets come and go from
// the feed; if the featured pet finds a home mid-round, the next one steps
// up. Only pets whose own listing is known, so the card always leads to that
// pet.
export function spotlightPet(pets, roundId) {
  if (!roundId) return null
  let best = null
  let low = Infinity
  for (const pet of pets || []) {
    if (!pet?.photo || !petHref(pet)) continue
    const score = hash(`${roundId}:${pet.id || pet.url}`)
    if (score < low) {
      low = score
      best = pet
    }
  }
  return best
}

// Beside the bracket: this round's adoptable pet. The contest is for the
// shelters, and the bracket is where readers come back to; one face with a
// name does more than a count. Renders nothing without an adoption page, a
// bracket round or a pet to show.
export default function AdoptSpotlight({ round }) {
  const c = useContest()
  const url = NEWSROOM.adoptUrl
  const ref = useRef(null)
  const [data, setData] = useState(null)
  const [photoFailed, setPhotoFailed] = useState(false)
  const roundId = round?.id || null

  useEffect(() => {
    if (!url || !roundId || !ref.current) return undefined
    let alive = true
    const load = () =>
      fetch(`${APP_BASE}adoptables.json`, { cache: 'no-cache' })
        .then((res) => (res.ok ? res.json() : null))
        .then((json) => alive && json?.pets?.length && setData(json))
        .catch(() => {})
    if (typeof IntersectionObserver === 'undefined') {
      load()
      return () => {
        alive = false
      }
    }
    const io = new IntersectionObserver(
      (seen) => {
        if (seen.some((e) => e.isIntersecting)) {
          io.disconnect()
          load()
        }
      },
      { rootMargin: '400px 0px' },
    )
    io.observe(ref.current)
    return () => {
      alive = false
      io.disconnect()
    }
  }, [url, roundId])

  if (!url || !round) return null
  const pet = data ? spotlightPet(data.pets, roundId) : null
  // Before the feed arrives the section holds no room: it is below the
  // bracket, so nothing above it moves when the pet appears.
  if (!pet) return <div ref={ref} />
  const label = roundLabel(round.seq, c.bracketSize)
  const facts = [pet.breed, pet.age].filter(Boolean).join(' · ')
  const total = data.total || data.pets.length
  const region = NEWSROOM.adoptRegion || NEWSROOM.region
  return (
    <section ref={ref} className="adopt-spot" aria-labelledby="adopt-spot-title">
      <a
        className="adopt-spot-photo"
        href={petHref(pet)}
        target="_blank"
        rel="noopener noreferrer"
        tabIndex={-1}
        aria-hidden="true"
        onClick={() => {
          handOff(pet)
          track('Adopt Spotlight', { pet: pet.name, round: label, to: 'pet' })
        }}
      >
        {photoFailed ? (
          <span className="adopt-button-paw">🐾</span>
        ) : (
          <img src={bigPhoto(pet.photo)} alt="" width="280" height="280" loading="lazy" decoding="async" onError={() => setPhotoFailed(true)} />
        )}
      </a>
      <div className="adopt-spot-text">
        <p className="adopt-button-kicker">
          <span aria-hidden="true">❤️</span> The {label}&rsquo;s adoptable pet
        </p>
        <h2 id="adopt-spot-title">Meet {pet.name}</h2>
        <p className="adopt-spot-facts">{facts || 'Waiting for a home'}</p>
        <p className="adopt-spot-why">
          Not in the bracket, and not waiting on votes: {pet.name} is waiting for a home in {region}.
        </p>
        <div className="adopt-spot-go">
          <a
            className="btn btn-primary"
            href={petHref(pet)}
            target="_blank"
            rel="noopener noreferrer"
            onClick={() => {
              handOff(pet)
              track('Adopt Spotlight', { pet: pet.name, round: label, to: 'pet' })
            }}
          >
            <span className="btn-clip">Meet {pet.name}</span> <Arrow size={15} />
            <span className="sr-only"> (opens in a new tab)</span>
          </a>
          <a className="adopt-spot-all" href={url} target="_blank" rel="noopener noreferrer" onClick={() => track('Adopt Spotlight', { pet: pet.name, round: label, to: 'all' })}>
            See all {fmtInt(total)}
            <span className="sr-only"> adoptable pets (opens in a new tab)</span>
          </a>
        </div>
      </div>
    </section>
  )
}
