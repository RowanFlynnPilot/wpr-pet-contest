import { useEffect, useRef } from 'react'
import { createPortal } from 'react-dom'
import { hostSized, postHeight, postNav } from '../lib/embed.js'
import { EMBEDDED } from '../lib/env.js'
import { Close } from './Icons.jsx'

const FOCUSABLE =
  'a[href], button:not(:disabled), input:not(:disabled):not([type="hidden"]), select:not(:disabled), textarea:not(:disabled), iframe, [tabindex]:not([tabindex="-1"])'

// Accessible dialog: focus moves in on open and back to the opener on close,
// Tab cycles inside, Escape closes, the page behind stops scrolling.
// In a WordPress frame grown to the page it takes over the frame instead of
// floating over it (see .takeover in app.css for why); in a fixed-height
// frame it floats, as on its own. `locked` holds it open while something
// must not be abandoned halfway, like a payment being confirmed.
export default function Modal({ label, onClose, children, head, locked = false, className = '' }) {
  const ref = useRef(null)
  const closeRef = useRef(onClose)
  useEffect(() => {
    closeRef.current = locked ? null : onClose
  })

  useEffect(() => {
    const dialog = ref.current
    const opener = document.activeElement
    const openerY = opener?.getBoundingClientRect?.().top + window.scrollY
    const pageTall = hostSized()
    if (pageTall) {
      document.body.classList.add('takeover')
      window.scrollTo(0, 0)
      postNav()
      postHeight()
    } else {
      document.body.style.overflow = 'hidden'
    }
    dialog.focus({ preventScroll: true })
    // In the fixed-height frame pasted into a WordPress page, part of the
    // frame is usually scrolled off the reader's screen, and a dialog
    // centered in the frame lands half out of sight. The frame cannot see
    // the page around it, but an IntersectionObserver reports which part of
    // it is on screen: the dialog is placed and sized inside that part.
    let io = null
    if (EMBEDDED && !pageTall && typeof IntersectionObserver === 'function') {
      const backdrop = dialog.parentElement
      io = new IntersectionObserver(
        ([e]) => {
          const r = e.intersectionRect
          if (r.height < 240) return
          backdrop.style.setProperty('--vis-top', `${Math.round(r.top)}px`)
          backdrop.style.setProperty('--vis-h', `${Math.round(r.height)}px`)
          backdrop.classList.add('in-frame')
        },
        { threshold: Array.from({ length: 41 }, (_, i) => i / 40) },
      )
      io.observe(backdrop)
    }

    const onKey = (e) => {
      if (e.key === 'Escape') {
        e.preventDefault()
        closeRef.current?.()
        return
      }
      if (e.key !== 'Tab') return
      const list = [...dialog.querySelectorAll(FOCUSABLE)].filter((el) => el.offsetParent !== null || el.tagName === 'IFRAME')
      if (!list.length) return
      const first = list[0]
      const last = list[list.length - 1]
      if (!dialog.contains(document.activeElement)) {
        e.preventDefault()
        first.focus()
      } else if (e.shiftKey && (document.activeElement === first || document.activeElement === dialog)) {
        e.preventDefault()
        last.focus()
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault()
        first.focus()
      }
    }
    document.addEventListener('keydown', onKey)

    return () => {
      document.removeEventListener('keydown', onKey)
      io?.disconnect()
      if (pageTall) {
        document.body.classList.remove('takeover')
        postHeight()
        // Put the reader back where they were on the page.
        requestAnimationFrame(() => {
          if (opener?.isConnected) opener.scrollIntoView({ block: 'center' })
          else if (Number.isFinite(openerY)) window.scrollTo(0, openerY)
        })
      } else {
        document.body.style.overflow = ''
      }
      if (opener instanceof HTMLElement && opener.isConnected) opener.focus({ preventScroll: true })
    }
  }, [])

  // On the body, never where it was opened from: a matchup card clips its
  // contents, and one with a transform (the pulse on a card a link points at)
  // would become what `position: fixed` measures from, leaving the dialog a
  // sliver inside the card. It also keeps the dialog out of the shell that a
  // takeover hides.
  return createPortal(
    <div
      className={`modal-backdrop${className ? ` ${className}-backdrop` : ''}`}
      onMouseDown={(e) => {
        if (e.target === e.currentTarget && !locked) onClose()
      }}
    >
      <div ref={ref} className={`modal${className ? ` ${className}` : ''}`} role="dialog" aria-modal="true" aria-label={label} tabIndex={-1}>
        <button type="button" className="modal-close" onClick={onClose} aria-label="Close" disabled={locked}>
          <Close />
        </button>
        {head}
        <div className="modal-body">{children}</div>
      </div>
    </div>,
    document.body,
  )
}
