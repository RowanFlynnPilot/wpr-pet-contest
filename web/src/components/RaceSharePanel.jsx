import { useEffect, useRef, useState } from 'react'
import { track } from '../lib/analytics.js'
import { toPng } from '../lib/graphics/draw.js'
import { fileName } from '../lib/graphics/layout.js'
import { RACE_FORMATS, renderRace } from '../lib/graphics/race.js'
import { downloadBlob, shareableFile, shareFile } from '../lib/graphics/save.js'
import './graphics.css'

// A race as an image to post: the card's faces, counts and chart, drawn in
// the browser (lib/graphics/race.js). Opened from the race card; it is
// handed plain values, like the pet's image maker.
// data: what renderRace draws; message: the text to go with it.
export default function RaceSharePanel({ data, message }) {
  const [formatId, setFormatId] = useState('square')
  const format = RACE_FORMATS.find((f) => f.id === formatId) || RACE_FORMATS[0]
  const names = `${data.a.entry.pet_name} vs. ${data.b.entry.pet_name}`
  // Redraw when what the image says changes, not on every clock tick.
  const key = JSON.stringify([formatId, data.copy, data.a.votes, data.b.votes, data.race?.points.length])
  const dataRef = useRef(data)
  useEffect(() => {
    dataRef.current = data
  })
  const frame = useRef(null)
  const [png, setPng] = useState(null) // { key, blob, file }
  const [error, setError] = useState(null)
  const [busy, setBusy] = useState(false)
  const name = fileName(data.a.entry.pet_name, 'vs', data.b.entry.pet_name, format.id, `${format.width}x${format.height}`)

  useEffect(() => {
    let alive = true
    const d = dataRef.current
    const dpr = Math.min(3, window.devicePixelRatio || 1)
    const scale = Math.min(1, (dpr * 480) / Math.max(format.width, format.height))
    renderRace(format, d, { scale })
      .then((canvas) => {
        if (!alive || !frame.current) return null
        canvas.className = 'gfx-canvas'
        canvas.setAttribute('role', 'img')
        canvas.setAttribute('aria-label', `Preview: ${names}, ${d.a.votes} to ${d.b.votes}. ${d.copy.headline}. ${d.copy.sub}`)
        frame.current.replaceChildren(canvas)
        // The full-size PNG, ready before anyone taps Share: browsers open
        // the share sheet only straight from a tap.
        return renderRace(format, d, { scale: 1 }).then(toPng)
      })
      .then((blob) => {
        if (alive && blob) setPng({ key, blob, file: shareableFile(blob, name) })
      })
      .catch((e) => alive && setError(e))
    return () => {
      alive = false
    }
  }, [key, format, name, names])

  const current = png?.key === key ? png : null

  async function download() {
    setError(null)
    setBusy(true)
    try {
      const blob = current?.blob || (await renderRace(format, dataRef.current, { scale: 1 }).then(toPng))
      downloadBlob(blob, name)
      track('Share Image', { format: format.id, from: 'race', method: 'download' })
    } catch (e) {
      setError(e)
    } finally {
      setBusy(false)
    }
  }

  async function share() {
    if (!current?.file) return
    setError(null)
    try {
      if (await shareFile(current.file, { title: names, text: message })) track('Share Image', { format: format.id, from: 'race', method: 'share' })
    } catch {
      setError(new Error('Sharing isn’t available here. Download the image, then post it from your photos.'))
    }
  }

  const tall = format.height > format.width
  return (
    <section className="race-share" aria-label="Share this race">
      <div className="chips gfx-formats" role="group" aria-label="Image size">
        {RACE_FORMATS.map((f) => (
          <button key={f.id} type="button" className="chip" aria-pressed={f.id === formatId} onClick={() => setFormatId(f.id)}>
            {f.label}
          </button>
        ))}
      </div>
      <div className="gfx-stage">
        <div
          ref={frame}
          className={`gfx-frame${current ? '' : ' skeleton'}`}
          style={{ width: `min(100%, calc(${tall ? 'min(440px, 60vh)' : '400px'} * ${format.width / format.height}))`, aspectRatio: `${format.width} / ${format.height}` }}
        />
      </div>
      <p className="small muted gfx-hint">
        {format.hint} · {format.width}×{format.height} PNG · the counts as of now
      </p>
      {error && (
        <div className="notice error" role="alert" style={{ marginBottom: 12 }}>
          <span>{error.message || 'We couldn’t make the image. Please try again.'}</span>
        </div>
      )}
      <div className="gfx-actions">
        {current?.file && (
          <button type="button" className="btn btn-primary" onClick={share}>
            Share image
          </button>
        )}
        <button type="button" className={`btn ${current?.file ? 'btn-quiet' : 'btn-primary'}`} onClick={download} disabled={busy}>
          {busy ? 'Preparing…' : 'Download PNG'}
        </button>
      </div>
    </section>
  )
}
