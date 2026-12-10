import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { motion, useSpring } from 'motion/react'
import { Cursor, CursorProvider, useCursor } from '@animate-ui/react/primitives/cursor'
import { spring, useTempoTransition } from '@animate-ui/react/utils/motion'

const mouseEnvironment =
  '(any-hover: hover) and (any-pointer: fine) and (prefers-reduced-motion: no-preference) and (forced-colors: none)'
const nativeTarget =
  'input, textarea, select, [contenteditable]:not([contenteditable=false]), [role=textbox], :disabled, [aria-disabled=true], iframe, .cursor-text, [data-slot=sidebar-rail]'
const restAngle = -32
type Mode = 'native' | 'arrow' | 'pressed'

function CursorArrow() {
  const [mode, setMode] = useState<Mode>('native')
  const layer = useRef<HTMLDivElement>(null)
  const { cursorX, cursorY } = useCursor()
  const timing = useTempoTransition(spring.highlight)
  const rotation = useSpring(restAngle, timing)

  useEffect(() => {
    const media = window.matchMedia(mouseEnvironment)
    const controller = new AbortController()
    const listen = { capture: true, passive: true, signal: controller.signal }
    let current: Mode = 'native'
    let headingX = 0
    let headingY = 0
    let lastPoint: { x: number; y: number } | null = null

    function change(next: Mode) {
      if (current === next) return
      current = next
      setMode(next)
    }
    function reset() {
      lastPoint = null
      change('native')
    }
    function point(target: EventTarget | null, x: number, y: number, pressed: boolean) {
      // Keep the cursor chosen at press time throughout pointer capture or text selection.
      if ((!pressed || current !== 'pressed') && (!(target instanceof Element) || target.closest(nativeTarget))) {
        change('native')
        return
      }
      if (current === 'native') {
        headingX = x
        headingY = y
        rotation.jump(restAngle)
      }
      const dx = x - headingX
      const dy = y - headingY
      if (Math.hypot(dx, dy) >= 2) {
        const direction = (Math.atan2(dy, dx) * 180) / Math.PI + 90
        const angle = rotation.get()
        const turn = ((((direction - angle) % 360) + 540) % 360) - 180
        rotation.set(angle + turn)
        headingX = x
        headingY = y
      }
      change(pressed ? 'pressed' : 'arrow')
    }
    function update(event: PointerEvent) {
      if (!media.matches || event.pointerType !== 'mouse' || (event.buttons & ~1) !== 0) return reset()
      const pressed = (event.buttons & 1) !== 0
      if (pressed && current === 'native' && event.type !== 'pointerdown') return
      // Kanban captures the drag before Animate UI's bubbling pointermove listener.
      if (pressed || event.type !== 'pointermove') {
        cursorX.set(event.clientX)
        cursorY.set(event.clientY)
      }
      lastPoint = { x: event.clientX, y: event.clientY }
      point(event.target, lastPoint.x, lastPoint.y, pressed)
    }
    function refresh() {
      if (lastPoint && current !== 'pressed') {
        const { x, y } = lastPoint
        point(document.elementFromPoint(x, y), x, y, false)
      }
    }
    function raiseAboveDrag(event: ToggleEvent) {
      const overlay = layer.current
      if (
        overlay &&
        event.newState === 'open' &&
        event.target instanceof Element &&
        event.target.hasAttribute('data-dnd-dragging')
      ) {
        // dnd-kit promotes the card into the browser's top layer on pickup.
        overlay.popover = 'manual'
        overlay.showPopover()
      }
    }
    let releaseFrame = 0
    function release(event: PointerEvent) {
      layer.current?.removeAttribute('popover')
      update(event)
      // Recheck the element under the pointer after capture ends and the card changes lanes.
      cancelAnimationFrame(releaseFrame)
      releaseFrame = requestAnimationFrame(refresh)
    }
    window.addEventListener('pointermove', update, listen)
    window.addEventListener('pointerdown', update, listen)
    window.addEventListener('pointerup', release, listen)
    window.addEventListener('pointercancel', reset, listen)
    window.addEventListener(
      'pointerout',
      (event) => {
        if (!event.relatedTarget) reset()
      },
      listen,
    )
    window.addEventListener('keydown', reset, listen)
    window.addEventListener('blur', reset, { signal: controller.signal })
    document.addEventListener('visibilitychange', reset, listen)
    document.addEventListener('scroll', refresh, listen)
    document.addEventListener('toggle', raiseAboveDrag, listen)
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
    }
  }, [cursorX, cursorY, rotation])

  return (
    mode !== 'native' && (
      <div ref={layer} className="smooth-cursor-layer" aria-hidden="true">
        <Cursor initial={false} style={{ width: 0, height: 0 }}>
          <motion.svg
            data-smooth-cursor={mode}
            width="24"
            height="24"
            focusable="false"
            style={{ rotate: rotation, originX: '0px', originY: '0px' }}
            animate={{ scale: mode === 'pressed' ? 0.86 : 1 }}
            transition={timing}
          >
            <path d="M0 0 L6.3 17 L0 13.6 L-6.3 17 Z" strokeWidth="1.5" strokeLinejoin="round" />
          </motion.svg>
        </Cursor>
      </div>
    )
  )
}

export function SmoothCursor() {
  return createPortal(
    <CursorProvider global>
      <CursorArrow />
    </CursorProvider>,
    document.body,
  )
}
