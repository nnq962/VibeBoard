import { useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { motion, useIsPresent } from 'motion/react'
import { scale, spring, useShouldReduceMotion, useTempoTransition } from '@animate-ui/react/utils/motion'

const inset = 8
const gap = 8
const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(value, max))

/** A note stays beside the selected passage, within the reading area, without changing the document's layout. */
export function PassageNote({ range, layer, children }: { range: Range; layer: HTMLElement; children: ReactNode }) {
  const surface = useRef<HTMLDivElement>(null)
  const [placement, setPlacement] = useState<{
    top: number
    left: number
    origin: string
    maxHeight: number
  } | null>(null)
  const present = useIsPresent()
  const reduce = useShouldReduceMotion()
  const transition = useTempoTransition(spring.pop)
  const hidden = { opacity: 0, scale: reduce ? 1 : scale.popover }
  const ready = placement !== null

  useLayoutEffect(() => {
    // Focus only after the measured surface is visible; never scroll the selected text into a new position.
    if (ready) surface.current?.querySelector('textarea')?.focus({ preventScroll: true })
  }, [ready])

  useLayoutEffect(() => {
    const element = surface.current
    const scroller = layer.parentElement?.querySelector('[data-overlay-scroll]')
    if (!element || !scroller || !present) return
    let side: 'top' | 'bottom' | undefined
    const place = () => {
      const bounds = layer.getBoundingClientRect()
      // Use untransformed sizes: the entrance scales the surface, not its placement.
      const height = element.offsetHeight
      const width = element.offsetWidth
      const rects = [...range.getClientRects()].filter((rect) => rect.width > 0 && rect.height > 0)
      if (!rects.length) return
      const visible = rects.filter((rect) => rect.bottom > bounds.top && rect.top < bounds.bottom)
      const passage = visible.length ? visible : rects
      const top = clamp(Math.min(...passage.map((rect) => rect.top)) - bounds.top, inset, bounds.height - inset)
      const bottom = clamp(Math.max(...passage.map((rect) => rect.bottom)) - bounds.top, inset, bounds.height - inset)
      const above = top - gap - inset
      const below = bounds.height - inset - bottom - gap
      // Keep the same side while scrolling if it still fits. Flip only to avoid clipping.
      if (!side || (side === 'top' ? above : below) < height) {
        side = below >= height ? 'bottom' : above >= height ? 'top' : below >= above ? 'bottom' : 'top'
      }
      const left = clamp(passage[0]!.left - bounds.left, 12, bounds.width - width - 12)
      const anchorX = clamp(passage[0]!.left - bounds.left - left + 16, 16, width - 16)
      const next = {
        top: clamp(side === 'bottom' ? bottom + gap : top - gap - height, inset, bounds.height - height - inset),
        left,
        origin: `${anchorX}px ${side === 'bottom' ? 'top' : 'bottom'}`,
        maxHeight: Math.max(0, bounds.height - inset * 2),
      }
      setPlacement((current) =>
        current?.top === next.top &&
        current.left === next.left &&
        current.origin === next.origin &&
        current.maxHeight === next.maxHeight
          ? current
          : next,
      )
    }
    place()
    const observer = new ResizeObserver(place)
    observer.observe(layer)
    observer.observe(element)
    scroller.addEventListener('scroll', place, { passive: true })
    window.addEventListener('resize', place)
    return () => {
      observer.disconnect()
      scroller.removeEventListener('scroll', place)
      window.removeEventListener('resize', place)
    }
  }, [range, layer, present])

  return (
    <div
      ref={surface}
      data-passage-note
      inert={!present}
      aria-hidden={!present || undefined}
      className="pointer-events-auto absolute w-88 max-w-[calc(100%-1.5rem)]"
      style={{
        top: placement?.top,
        left: placement?.left,
        visibility: placement ? 'visible' : 'hidden',
      }}
    >
      <motion.div
        initial={hidden}
        animate={{ opacity: 1, scale: 1, transition }}
        exit={{ ...hidden, transition }}
        style={{ transformOrigin: placement?.origin, maxHeight: placement?.maxHeight }}
        className="overflow-y-auto overscroll-contain rounded-xl border bg-popover p-3.5 text-popover-foreground shadow-lg"
      >
        {children}
      </motion.div>
    </div>
  )
}
