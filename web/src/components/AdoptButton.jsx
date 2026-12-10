import { useEffect, useRef, useState } from 'react'
import { useReducedMotion } from '../lib/hooks.js'
import { NEWSROOM } from '../config.js'
import { fetchFeaturedAdoptable } from '../lib/api.js'
import { handOff } from '../lib/adoptHandoff.js'
import { track } from '../lib/analytics.js'
import { APP_BASE } from '../lib/env.js'
import { fmtInt } from '../lib/format.js'
import { Arrow } from './Icons.jsx'

// One of the newsroom's adoptable pets, picked at random: its name and photo
// open that pet, and a line under it opens the whole adoption page. The pets
// come from adoptables.json, built at deploy
// (scripts/adoptables.mjs); without it, the newsroom's featured pet; without
// that, a plain invitation. Loaded only when the button nears the screen.
const clean = (name) =>
  String(name || '')
    .replace(/\*[^*]*\*/g, '')
    .replace(/\([^)]*\)/g, '')
    .replace(/\s+/g, ' ')
    .trim()

const shuffle = (list) => {
  const out = [...list]
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[out[i], out[j]] = [out[j], out[i]]
  }
  return out
}

// The feed's thumbnails are 120px; the showcase asks the same host for a larger cut.
export const bigPhoto = (src) => String(src || '').replace(/,w_\d+,/, ',w_280,')

export const SHOWN = 4
export const ROTATE_MS = 4200

// Several pets at once, one changing every few seconds: faces are what stop
// a reader, and one small face was easy to pass. `pool` is already shuffled,
// so walking it in order shows every pet before any repeats.
function Showcase({ pool, total, url, region, className, innerRef }) {
  const reduced = useReducedMotion()
  const [slots, setSlots] = useState(() => pool.slice(0, SHOWN))
  const next = useRef(SHOWN)
  const turn = useRef(0)
  const [paused, setPaused] = useState(false)
  useEffect(() => {
    if (reduced || paused || pool.length <= SHOWN) return undefined
    const t = setInterval(() => {
      if (document.hidden) return
      const pet = pool[next.current % pool.length]
      const at = turn.current % SHOWN
      next.current += 1
      turn.current += 1
      setSlots((cur) => cur.map((p, i) => (i === at ? pet : p)))
    }, ROTATE_MS)
    return () => clearInterval(t)
  }, [reduced, paused, pool])
  return (
    <section
      ref={innerRef}
      className={`adopt-card adopt-show ${className}`}
      aria-label="Adoptable pets"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={() => setPaused(false)}
    >
      <div className="adopt-show-text">
        <p className="adopt-button-kicker">
          <span aria-hidden="true">❤️</span> Adopt a pet
        </p>
        <h3>
          <b>{fmtInt(total)}</b> pets are waiting for a home
        </h3>
        <p className="adopt-show-sub">From shelters across {region}. Here are a few of them.</p>
        <a className="btn btn-primary" href={url} target="_blank" rel="noopener noreferrer" onClick={() => track('Adopt Button', { pet: 'none', to: 'all' })}>
          Meet all {fmtInt(total)} <Arrow size={15} />
          <span className="sr-only"> (opens in a new tab)</span>
        </a>
      </div>
      <ul className="adopt-show-pets">
        {slots.map((pet, i) => (
          <li key={i}>
            <a
              key={pet.id || pet.name}
              className="adopt-pet"
              href={petHref(pet) || url}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => {
                handOff(pet)
                track('Adopt Button', { pet: pet.name, to: petHref(pet) ? 'pet' : 'all' })
              }}
            >
              <span className="adopt-pet-photo">
                <img src={bigPhoto(pet.photo)} alt="" width="280" height="280" loading="lazy" decoding="async" />
              </span>
              <span className="adopt-pet-name">{pet.name}</span>
              <span className="adopt-pet-facts">{[pet.breed, pet.age].filter(Boolean).join(' · ') || 'Waiting for a home'}</span>
              <span className="sr-only"> (opens in a new tab)</span>
            </a>
          </li>
        ))}
      </ul>
    </section>
  )
}

async function pickPet() {
  try {
    const res = await fetch(`${APP_BASE}adoptables.json`, { cache: 'no-cache' })
    if (res.ok) {
      const data = await res.json()
      if (data?.pets?.length) {
        const pool = shuffle(data.pets)
        return { ...pool[0], total: data.total || pool.length, pool }
      }
    }
  } catch {
    // Not built here (dev, or the feed was down at deploy): fall through.
  }
  const featured = await fetchFeaturedAdoptable()
  return featured ? { name: clean(featured.name), species: featured.species, breed: featured.breed, age: featured.age, photo: null } : null
}

// Where the pet's name and photo go: the pet itself, in the newsroom's adopt
// widget when it has one, else on its own Adopt-a-Pet page. Null when the
// listing is unknown (the featured-pet fallback), so the card has one link.
export function petHref(pet, page = NEWSROOM.adoptPetPage) {
  if (!pet) return null
  if (page && /^aap-\d+$/.test(pet.id || '')) return `${page}#pet/${pet.id}`
  return /^https:\/\/www\.adoptapet\.com\/pet\//.test(pet.url || '') ? pet.url : null
}

export default function AdoptButton({ className = '' }) {
  const url = NEWSROOM.adoptUrl
  const ref = useRef(null)
  const [pet, setPet] = useState(null)
  const [photoFailed, setPhotoFailed] = useState(false)

  useEffect(() => {
    if (!url || !ref.current) return
    let alive = true
    const load = () => pickPet().then((p) => alive && p && setPet(p))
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
  }, [url])

  if (!url) return null
  const region0 = NEWSROOM.adoptRegion || NEWSROOM.region
  if (pet?.pool?.length >= SHOWN) return <Showcase pool={pet.pool} total={pet.total} url={url} region={region0} className={className} innerRef={ref} />
  const facts = pet ? [pet.breed, pet.age].filter(Boolean).join(' · ') : ''
  const others = pet?.total > 1 ? pet.total - 1 : 0
  const region = NEWSROOM.adoptRegion || NEWSROOM.region
  const profile = petHref(pet)
  // With a pet's listing the card has two ways in: the pet, and every pet.
  // Without one, the whole card opens the adoption page, as before.
  return (
    <div ref={ref} className={`adopt-card${pet ? ' has-pet' : ''}${profile ? ' has-profile' : ''} ${className}`}>
      <a
        className="adopt-button"
        href={profile || url}
        target="_blank"
        rel="noopener noreferrer"
        onClick={() => {
          if (profile) handOff(pet)
          track('Adopt Button', { pet: pet?.name || 'none', to: profile ? 'pet' : 'all' })
        }}
      >
        <span className="adopt-button-photo">
          {pet?.photo && !photoFailed ? (
            <img src={pet.photo} alt="" width="64" height="64" decoding="async" onError={() => setPhotoFailed(true)} />
          ) : (
            <span className="adopt-button-paw" aria-hidden="true">
              🐾
            </span>
          )}
          <span className="adopt-button-heart" aria-hidden="true">
            ❤️
          </span>
        </span>
        <span className="adopt-button-text">
          <span className="adopt-button-kicker">Adopt a pet</span>
          <span className="adopt-button-title">{pet ? `Meet ${pet.name}` : 'Meet a pet who needs a home'}</span>
          <span className="adopt-button-sub">
            {!pet
              ? `Adoptable pets from shelters across ${region}`
              : profile
                ? facts || 'Waiting for a home'
                : [facts, others ? `one of ${fmtInt(pet.total)} pets waiting` : 'waiting for a home'].filter(Boolean).join(' · ')}
          </span>
        </span>
        <span className="adopt-button-go" aria-hidden="true">
          <Arrow size={18} />
        </span>
        <span className="sr-only"> (opens in a new tab)</span>
      </a>
      {profile && (
        <a
          className="adopt-all"
          href={url}
          target="_blank"
          rel="noopener noreferrer"
          onClick={() => track('Adopt Button', { pet: pet.name, to: 'all' })}
        >
          <span>
            {others ? `Browse all ${fmtInt(pet.total)} adoptable pets` : `Browse adoptable pets in ${region}`}
          </span>
          <Arrow size={15} />
          <span className="sr-only"> (opens in a new tab)</span>
        </a>
      )}
    </div>
  )
}
