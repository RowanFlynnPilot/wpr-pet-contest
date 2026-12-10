// One matchup's race as a share image: the two faces and their counts, what
// happened in a line, and the chart from the race card. Drawn at export
// size; render() scales for previews.
import { C, F, drawBlock, drawFlag, drawPhoto, fillRect, fitBlock, loadPhoto, pawTexture, render, runs, textBlock } from './draw.js'
import { fmtCount } from './layout.js'
import { monotonePath } from '../race.js'
import { TIME_ZONE } from '../format.js'

export const RACE_FORMATS = [
  { id: 'square', label: 'Square', hint: 'For a feed post', width: 1080, height: 1080 },
  { id: 'story', label: 'Story', hint: 'For Instagram and Facebook Stories', width: 1080, height: 1920 },
]

// The sizes that differ between the two. `safe` keeps clear of a Story's
// own buttons, top and bottom.
const SPEC = {
  square: { M: 64, top: 40, bottom: 44, flag: 60, mark: 28, photo: 188, name: 46, count: 84, head: 62, sub: 30, face: 30, stats: false, gap: 22 },
  story: { M: 72, top: 170, bottom: 200, flag: 84, mark: 38, photo: 340, name: 60, count: 118, head: 84, sub: 38, face: 40, stats: true, gap: 40 },
}

const day = new Intl.DateTimeFormat('en-US', { timeZone: TIME_ZONE, weekday: 'short' })
const WHITE = '#ffffff'

// d: { a, b: { entry, votes }, leader: 'a' | 'b' | null, copy (raceShareCopy),
//      race (raceSeries), from, to, days: [ms], where }
export function renderRace(format, d, { scale = 1 } = {}) {
  const s = SPEC[format.id] || SPEC.square
  const text = [d.a.entry.pet_name, d.b.entry.pet_name, d.copy.headline, d.copy.sub].join(' ')
  return render({ width: format.width, height: format.height, scale, text, draw: (ctx, assets) => draw(ctx, format, s, d, assets) })
}

async function draw(ctx, { width: W, height: H }, s, d, { brand }) {
  const CW = W - s.M * 2
  const photos = await Promise.all([loadPhoto(d.a.entry, 800), loadPhoto(d.b.entry, 800)])

  fillRect(ctx, 0, 0, W, H, C.tealDeep)
  pawTexture(ctx, 0, 0, W, H, WHITE, 0.035)

  let y = drawFlag(ctx, brand, { cx: W / 2, y: s.top, badge: s.flag, wordmark: s.mark, gap: 16, tone: 'dark' }).bottom + s.gap
  y = textBlock(ctx, d.copy.kicker, { x: s.M, y, maxWidth: CW, font: F.sans(800), color: C.sun, align: 'center', upper: true, track: 0.16, maxSize: Math.round(s.sub * 0.86), maxLines: 1 }).bottom + s.gap

  // The two sides: face, name with its line's swatch, count.
  const colW = CW / 2 - s.M / 2
  const sides = [
    { ...d.a, key: 'a', x: s.M, img: photos[0], color: C.sun },
    { ...d.b, key: 'b', x: W - s.M - colW, img: photos[1], color: WHITE },
  ]
  const names = sides.map((p) => fitBlock(ctx, p.entry.pet_name, { maxWidth: colW, font: F.display(700), maxSize: s.name, minSize: Math.round(s.name * 0.6), floor: Math.round(s.name * 0.6), maxLines: 1 }))
  const nameSize = Math.min(...names.map((n) => n.size))
  const top = y
  sides.forEach((p, i) => {
    const front = d.leader === p.key
    const px = p.x + (colW - s.photo) / 2
    const r = Math.round(s.photo * 0.16)
    const ring = Math.round(s.photo * 0.035)
    fillRect(ctx, px - ring, top - ring, s.photo + ring * 2, s.photo + ring * 2, front ? C.sun : 'rgba(255, 255, 255, 0.28)', r + ring)
    drawPhoto(ctx, p.img, px, top, s.photo, s.photo, { radius: r })
    let yy = top + s.photo + ring + s.gap * 0.6
    const n = fitBlock(ctx, p.entry.pet_name, { maxWidth: colW, font: F.display(700), maxSize: nameSize, minSize: nameSize, floor: nameSize, maxLines: 1 })
    yy = drawBlock(ctx, n, { x: p.x, y: yy, color: WHITE, align: 'center' })
    swatch(ctx, p.x + colW / 2, yy + s.gap * 0.3, s.name * 1.5, p.key, p.color)
    yy += s.gap * 0.6 + 8
    const cnt = fitBlock(ctx, fmtCount(p.votes), { maxWidth: colW, font: F.mono(700), tight: true, maxSize: s.count, minSize: Math.round(s.count * 0.5), floor: Math.round(s.count * 0.5), maxLines: 1 })
    y = Math.max(y, drawBlock(ctx, cnt, { x: p.x, y: yy, color: front || !d.leader ? WHITE : C.onDeep, align: 'center' }))
    if (i === 0) {
      ctx.font = F.sans(700)(Math.round(s.sub * 0.9))
      ctx.fillStyle = C.onDeep
      ctx.textAlign = 'center'
      ctx.fillText('vs.', W / 2, top + s.photo / 2 + s.sub * 0.3)
      ctx.textAlign = 'left'
    }
  })
  y += s.gap

  y = textBlock(ctx, d.copy.headline, { x: s.M, y, maxWidth: CW, font: F.display(700), color: WHITE, align: 'center', maxSize: s.head, minSize: Math.round(s.head * 0.62), maxLines: 2 }).bottom + s.gap * 0.5
  y = textBlock(ctx, d.copy.sub, { x: s.M, y, maxWidth: CW, font: F.sans(600), color: C.onDeep, align: 'center', maxSize: s.sub, minSize: Math.round(s.sub * 0.8), maxLines: 3 }).bottom + s.gap

  // From the bottom up: where to go, then the figures; the chart takes what is left.
  const urlSize = Math.round(s.sub * 1.05)
  let bottom = H - s.bottom
  runs(
    ctx,
    [
      { text: `${d.copy.cta} `, font: F.sans(600), size: urlSize, color: C.onDeep },
      { text: d.where, font: F.sans(800), size: urlSize, color: WHITE },
    ],
    { x: s.M, y: bottom, maxWidth: CW, align: 'center' },
  )
  bottom -= urlSize + s.gap
  if (s.stats && d.copy.stats.length) {
    const tileH = Math.round(s.sub * 3.4)
    bottom -= tileH
    statTiles(ctx, d.copy.stats, s.M, bottom, CW, tileH, s)
    bottom -= s.gap
  }
  const labels = Math.round(s.sub * 1.1)
  if (d.race && bottom - labels - y > 120) chart(ctx, d, sides, { x: s.M, y, w: CW, h: bottom - labels - y, face: s.face, label: Math.round(s.sub * 0.74) })
}

// The key to a line, under its pet's name: solid for a, dashed for b, as drawn.
function swatch(ctx, cx, y, w, key, color) {
  ctx.save()
  ctx.strokeStyle = color
  ctx.lineWidth = 6
  ctx.lineCap = 'round'
  if (key === 'b') ctx.setLineDash([14, 12])
  ctx.beginPath()
  ctx.moveTo(cx - w / 2, y)
  ctx.lineTo(cx + w / 2, y)
  ctx.stroke()
  ctx.restore()
}

function statTiles(ctx, stats, x, y, w, h, s) {
  const gap = 14
  const tw = (w - gap * (stats.length - 1)) / stats.length
  stats.forEach((st, i) => {
    const tx = x + i * (tw + gap)
    fillRect(ctx, tx, y, tw, h, 'rgba(0, 0, 0, 0.24)', 18)
    const pad = 20
    const b = textBlock(ctx, st.label, { x: tx + pad, y: y + pad, maxWidth: tw - pad * 2, font: F.sans(800), color: C.onDeep, upper: true, track: 0.1, maxSize: Math.round(s.sub * 0.56), maxLines: 1 }).bottom
    textBlock(ctx, st.value, { x: tx + pad, y: b + 10, maxWidth: tw - pad * 2, font: F.sans(700), color: WHITE, maxSize: Math.round(s.sub * 0.86), minSize: Math.round(s.sub * 0.6), maxLines: 2 })
  })
}

function chart(ctx, d, sides, { x, y, w, h, face, label }) {
  const { points, max, flips } = d.race
  // Room on the right for a face at each line's tip.
  const pw = w - face * 2 - 8
  const px = (t) => x + ((t - d.from) / (d.to - d.from)) * pw
  const py = (v) => y + h - (v / (max * 1.08)) * (h - face)
  const base = y + h

  // Days: a faint rule where each starts, its name under the baseline.
  for (const t of d.days) {
    const dx = px(t)
    fillRect(ctx, dx - 1, y, 2, h, 'rgba(255, 255, 255, 0.14)')
    if (dx + label * 2.6 < x + pw) {
      ctx.font = F.sans(700)(label)
      ctx.fillStyle = C.onDeep
      ctx.fillText(day.format(t), dx + 8, base + label * 1.5)
    }
  }
  fillRect(ctx, x, base - 1, w, 3, 'rgba(255, 255, 255, 0.4)')

  const path = (k) => monotonePath(points.map((p) => ({ x: px(p.t), y: py(p[k]) })))
  const dA = path('a')
  const dB = path('b')
  const x0 = px(points[0].t).toFixed(1)
  const x1 = px(points[points.length - 1].t).toFixed(1)
  const under = (p) => new Path2D(`${p}L${x1} ${base}L${x0} ${base}Z`)
  const over = (p) => new Path2D(`${p}L${x1} ${y}L${x0} ${y}Z`)
  // The lead, tinted: under the leader's line and over the other's.
  for (const [lead, other, fill] of [[dA, dB, C.sun], [dB, dA, WHITE]]) {
    ctx.save()
    ctx.clip(under(lead))
    ctx.clip(over(other))
    ctx.globalAlpha = 0.26
    ctx.fillStyle = fill
    ctx.fillRect(x, y, w, h)
    ctx.restore()
  }
  ctx.save()
  ctx.lineJoin = 'round'
  ctx.lineCap = 'round'
  ctx.shadowColor = 'rgba(0, 0, 0, 0.35)'
  ctx.shadowBlur = 10
  ctx.setLineDash([16, 12])
  ctx.strokeStyle = WHITE
  ctx.lineWidth = 6
  ctx.stroke(new Path2D(dB))
  ctx.setLineDash([])
  ctx.strokeStyle = C.sun
  ctx.lineWidth = 7
  ctx.stroke(new Path2D(dA))
  ctx.restore()

  // Each lead change, on the baseline, in the colour of the pet that took it.
  for (const f of flips) {
    ctx.save()
    ctx.translate(px(f.t), base)
    ctx.rotate(Math.PI / 4)
    fillRect(ctx, -9, -9, 18, 18, f.side === 'a' ? C.sun : WHITE, 3)
    ctx.restore()
  }

  // The faces at the tips, eased apart when the counts are close.
  const last = points[points.length - 1]
  const tx = px(last.t) + face + 4
  let ya = py(last.a)
  let yb = py(last.b)
  const need = face * 2 + 6
  if (Math.abs(ya - yb) < need) {
    const mid = (ya + yb) / 2
    const up = last.a >= last.b ? -1 : 1
    ya = mid + (up * need) / 2
    yb = mid - (up * need) / 2
  }
  const clamp = (v) => Math.min(base - face, Math.max(y + face, v))
  for (const [p, cy] of [[sides[1], clamp(yb)], [sides[0], clamp(ya)]]) {
    ctx.beginPath()
    ctx.arc(tx, cy, face + 5, 0, Math.PI * 2)
    ctx.fillStyle = p.color
    ctx.fill()
    drawPhoto(ctx, p.img, tx - face, cy - face, face * 2, face * 2, { radius: face })
  }
}
