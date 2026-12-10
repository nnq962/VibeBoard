import { useEffect, useRef } from 'react'
import { createPortal } from 'react-dom'
import { motion, useSpring } from 'motion/react'
import { spring, useTempoTransition } from '@animate-ui/react/utils/motion'

const mouseEnvironment =
  '(any-hover: hover) and (any-pointer: fine) and (prefers-reduced-motion: no-preference) and (forced-colors: none)'
const nativeTarget =
  'input, textarea, select, [contenteditable]:not([contenteditable=false]), [role=textbox], :disabled, [aria-disabled=true], iframe, dialog, [popover]'
const controlTarget = 'button, a[href], summary, [role=button], [role=link], [role=tab], [role=option], [data-task]'
const maxLag = 1.5
const restAngle = -32

/** A decorative mouse layer. The browser remains responsible for every click, selection and drag. */
export function SmoothCursor() {
  const graphic = useRef<SVGSVGElement>(null)
  const timing = useTempoTransition(spring.highlight)
  const x = useSpring(0, timing)
  const y = useSpring(0, timing)
  const rotation = useSpring(restAngle, timing)

  useEffect(() => {
    const cursor = graphic.current!
    const media = window.matchMedia(mouseEnvironment)
    let target: Element | null = null
    let tracking = false
    let interactive = false
    let lastX = 0
    let lastY = 0
    let headingX = 0
    let headingY = 0
    let releaseFrame = 0

    function hide() {
      if (!target) return
      target.removeAttribute('data-cursor-target')
      target = null
      cursor.removeAttribute('data-active')
      x.stop()
      y.stop()
      rotation.stop()
    }

    function reset() {
      tracking = false
      hide()
    }

    function point(at: EventTarget | null, px: number, py: number) {
      const visible = target !== null
      if (!(at instanceof Element) || at.closest(nativeTarget)) return hide()

      if (at !== target) {
        // Restore the previous element first so a child doesn't inherit its cursor:none.
        target?.removeAttribute('data-cursor-target')
        const style = getComputedStyle(at).cursor
        if (style !== 'auto' && style !== 'default' && style !== 'pointer') return hide()
        target = at
        interactive = style === 'pointer' || !!at.closest(controlTarget)
        at.setAttribute('data-cursor-target', '')
      }
      if (!visible) {
        headingX = px
        headingY = py
        rotation.jump(restAngle)
      }

      // Bound the visual lag even on a fast sweep. Controls always use the exact hotspot.
      const dx = x.get() - px
      const dy = y.get() - py
      const distance = Math.hypot(dx, dy)
      if (!visible || interactive) {
        x.jump(px)
        y.jump(py)
      } else {
        if (distance > maxLag) {
          x.jump(px + (dx / distance) * maxLag)
          y.jump(py + (dy / distance) * maxLag)
        }
        x.set(px)
        y.set(py)
      }
      const moveX = px - headingX
      const moveY = py - headingY
      if (Math.hypot(moveX, moveY) >= 2) {
        const direction = (Math.atan2(moveY, moveX) * 180) / Math.PI + 90
        const current = rotation.get()
        const turn = ((((direction - current) % 360) + 540) % 360) - 180
        rotation.set(current + turn)
        headingX = px
        headingY = py
      }
      if (!visible) cursor.setAttribute('data-active', '')
    }

    function move(event: PointerEvent) {
      if (!media.matches || event.pointerType !== 'mouse' || event.buttons) return reset()
      tracking = true
      lastX = event.clientX
      lastY = event.clientY
      point(event.target, lastX, lastY)
    }
    function refresh() {
      if (tracking) point(document.elementFromPoint(lastX, lastY), lastX, lastY)
    }
    function release(event: PointerEvent) {
      move(event)
      // A drag source can retain pointer capture until release, then move to another lane.
      cancelAnimationFrame(releaseFrame)
      if (tracking) releaseFrame = requestAnimationFrame(refresh)
    }
    function leave(event: PointerEvent) {
      if (!event.relatedTarget) reset()
    }

    const controller = new AbortController()
    const listen = { capture: true, passive: true, signal: controller.signal }
    window.addEventListener('pointerover', move, listen)
    window.addEventListener('pointermove', move, listen)
    window.addEventListener('pointerup', release, listen)
    window.addEventListener('pointerout', leave, listen)
    window.addEventListener('pointerdown', reset, listen)
    window.addEventListener('pointercancel', reset, listen)
    window.addEventListener('dragstart', reset, listen)
    window.addEventListener('keydown', reset, listen)
    window.addEventListener('blur', reset, { signal: controller.signal })
    document.addEventListener('visibilitychange', reset, listen)
    document.addEventListener('scroll', refresh, listen)
    media.addEventListener(
      'change',
      () => {
        if (!media.matches) reset()
      },
      { signal: controller.signal },
    )
    return () => {
      controller.abort()
      cancelAnimationFrame(releaseFrame)
      reset()
    }
  }, [x, y, rotation])

  return createPortal(
    <div className="smooth-cursor-layer" aria-hidden="true">
      <motion.svg
        ref={graphic}
        data-smooth-cursor=""
        width="24"
        height="24"
        focusable="false"
        style={{ x, y, rotate: rotation, originX: '0px', originY: '0px' }}
      >
        <path d="M0 0 L6.3 17 L0 13.6 L-6.3 17 Z" strokeWidth="1.5" strokeLinejoin="round" />
      </motion.svg>
    </div>,
    document.body,
  )
}
