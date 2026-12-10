import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { motion, useMotionValue, useSpring } from 'motion/react'
import { spring, useTempoTransition } from '@animate-ui/react/utils/motion'

/** Where the drawn cursor is used: a mouse, motion allowed, and the system's own colors not forced. */
const mouseEnvironment =
  '(any-hover: hover) and (any-pointer: fine) and (prefers-reduced-motion: no-preference) and (forced-colors: none)'
/** Places that take typing: the cursor becomes an I-beam there. */
const textTarget =
  'input:not([type=checkbox], [type=radio], [type=button], [type=submit], [type=range], [type=color], [type=file]), textarea, [contenteditable]:not([contenteditable=false]), [role=textbox], .cursor-text'
/** Controls that do nothing now: the arrow shows dimmed. */
const disabledTarget = ':disabled, [aria-disabled=true]'
/** An embedded page draws its own cursor. */
const frameTarget = 'iframe'
/** The arrow leans left at rest, like the system's. */
const restAngle = -32

type Shape = 'hidden' | 'arrow' | 'text'
interface Look {
  shape: Shape
  pressed: boolean
  dimmed: boolean
}
const hidden: Look = { shape: 'hidden', pressed: false, dimmed: false }

/** A rounded arrow, tip at (0, 0) pointing up; the spring turns it towards where the mouse is heading. */
function Arrow({ look, rotation }: { look: Look; rotation: ReturnType<typeof useSpring> }) {
  const timing = useTempoTransition(spring.highlight)
  return (
    <motion.svg
      data-smooth-cursor={look.pressed ? 'pressed' : 'arrow'}
      data-dimmed={look.dimmed || undefined}
      width="24"
      height="24"
      focusable="false"
      style={{ rotate: rotation, originX: '0px', originY: '0px' }}
      animate={{ scale: look.pressed ? 0.86 : 1, opacity: look.dimmed ? 0.55 : 1 }}
      transition={timing}
    >
      <path
        d="M0 0 L7.6 18.2 Q8.2 19.8 6.6 19.2 L0 16.4 L-6.6 19.2 Q-8.2 19.8 -7.6 18.2 Z"
        strokeWidth="1.6"
        strokeLinejoin="round"
      />
    </motion.svg>
  )
}

/** An I-beam centred on the pointer, drawn twice so it reads on light and dark text alike. */
function Beam() {
  const shape = 'M-3.5 -9.5 Q0 -9 0 -6.5 V6.5 Q0 9 -3.5 9.5 M3.5 -9.5 Q0 -9 0 -6.5 M0 6.5 Q0 9 3.5 9.5'
  return (
    <svg data-smooth-cursor="text" width="24" height="24" focusable="false" className="overflow-visible">
      <path d={shape} className="smooth-cursor-halo" />
      <path d={shape} className="smooth-cursor-beam" />
    </svg>
  )
}

function CursorShape() {
  const [look, setLook] = useState<Look>(hidden)
  const layer = useRef<HTMLDivElement>(null)
  const cursorX = useMotionValue(0)
  const cursorY = useMotionValue(0)
  const rotation = useSpring(restAngle, useTempoTransition(spring.highlight))

  useEffect(() => {
    const media = window.matchMedia(mouseEnvironment)
    const controller = new AbortController()
    const listen = { capture: true, passive: true, signal: controller.signal }
    let current = hidden
    let headingX = 0
    let headingY = 0
    let lastPoint: { x: number; y: number } | null = null
    // The system cursor is hidden by one class set here, not toggled by pointer events: some browsers report the
    // pointer leaving (relatedTarget null) when the element under it is replaced, which used to bring it back.
    const root = document.documentElement
    const own = () => root.classList.toggle('smooth-cursor-on', media.matches && current.shape !== 'hidden')

    function show(next: Look) {
      if (current.shape === next.shape && current.pressed === next.pressed && current.dimmed === next.dimmed) return
      current = next
      setLook(next)
    }
    /**
     * The pointer left the page, the window lost focus or the tab was hidden: hand back to the system cursor, which
     * must show even if the pointer then rests over the page. The next mouse move takes over again.
     */
    function hide() {
      lastPoint = null
      root.classList.remove('smooth-cursor-on')
      show(hidden)
    }
    function turn(x: number, y: number) {
      const dx = x - headingX
      const dy = y - headingY
      if (Math.hypot(dx, dy) < 2) return
      const direction = (Math.atan2(dy, dx) * 180) / Math.PI + 90
      const angle = rotation.get()
      rotation.set(angle + ((((direction - angle) % 360) + 540) % 360) - 180)
      headingX = x
      headingY = y
    }
    function point(target: EventTarget | null, x: number, y: number, pressed: boolean) {
      const element = target instanceof Element ? target : null
      if (element?.closest(frameTarget)) return hide()
      if (current.shape === 'hidden') {
        headingX = x
        headingY = y
        rotation.jump(restAngle)
      }
      // A press keeps the shape it started with: selecting text stays an I-beam, a drag stays an arrow.
      const shape =
        pressed && current.pressed ? current.shape : element?.closest(textTarget) ? 'text' : ('arrow' as const)
      if (shape === 'arrow') turn(x, y)
      show({ shape, pressed, dimmed: shape === 'arrow' && !pressed && Boolean(element?.closest(disabledTarget)) })
    }
    function update(event: PointerEvent) {
      if (!media.matches || event.pointerType !== 'mouse') return hide()
      root.classList.add('smooth-cursor-on')
      // Only the main button presses the arrow; right and middle clicks leave it as it is.
      const pressed = (event.buttons & 1) !== 0
      cursorX.set(event.clientX)
      cursorY.set(event.clientY)
      lastPoint = { x: event.clientX, y: event.clientY }
      point(event.target, lastPoint.x, lastPoint.y, pressed)
    }
    function refresh() {
      if (lastPoint && !current.pressed) {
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
    // A cancelled press (the system took the pointer) ends the press, not the cursor.
    window.addEventListener(
      'pointercancel',
      () => {
        layer.current?.removeAttribute('popover')
        if (current.pressed) show({ ...current, pressed: false })
      },
      listen,
    )
    // Leaving <html> means leaving the page or entering an iframe; an element replaced under the pointer does not
    // count, unlike a pointerout with no relatedTarget.
    root.addEventListener('mouseleave', hide, { passive: true, signal: controller.signal })
    window.addEventListener('blur', hide, { signal: controller.signal })
    document.addEventListener(
      'visibilitychange',
      () => {
        if (document.hidden) hide()
      },
      listen,
    )
    document.addEventListener('scroll', refresh, listen)
    document.addEventListener('toggle', raiseAboveDrag, listen)
    media.addEventListener(
      'change',
      () => {
        own()
        if (!media.matches) hide()
      },
      { signal: controller.signal },
    )
    return () => {
      root.classList.remove('smooth-cursor-on')
      controller.abort()
      cancelAnimationFrame(releaseFrame)
    }
  }, [cursorX, cursorY, rotation])

  return (
    look.shape !== 'hidden' && (
      <div ref={layer} className="smooth-cursor-layer" aria-hidden="true">
        <motion.div data-slot="cursor" className="fixed top-0 left-0 size-0" style={{ x: cursorX, y: cursorY }}>
          {look.shape === 'text' ? <Beam /> : <Arrow look={look} rotation={rotation} />}
        </motion.div>
      </div>
    )
  )
}

/** The page's own mouse cursor: a rounded arrow that turns the way it moves, and an I-beam over text. */
export function SmoothCursor() {
  return createPortal(<CursorShape />, document.body)
}
