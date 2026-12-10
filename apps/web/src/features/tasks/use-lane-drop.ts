import { useRef, useState } from 'react'
import type { Status } from '@vibeboard/contracts'

/** Where a dragged card would land: its lane, the card it would sit before (null for the end), and where to draw that. */
export interface LaneDrop {
  lane: Status
  before: string | null
  /** Offset of the insertion line from the top of the lane's card list, in px. */
  y: number
}

/** Half the gap between cards: the insertion line sits in the middle of it. */
const halfGap = 5

/**
 * Tracks where the card being dragged would be dropped, from the pointer's height among the other cards of the lane
 * under it: above a card's middle puts it before that card. Updates state only when the place changes.
 */
export function useLaneDrop() {
  const [drop, setDrop] = useState<LaneDrop | null>(null)
  const current = useRef<LaneDrop | null>(null)

  function update(next: LaneDrop | null) {
    const same =
      next === current.current ||
      (next &&
        current.current &&
        next.lane === current.current.lane &&
        next.before === current.current.before &&
        next.y === current.current.y)
    if (same) return
    current.current = next
    setDrop(next)
  }

  /** Reads the place for a pointer at `y` over `lane`, leaving out the dragged card `id`. */
  function track(root: HTMLElement | null, lane: Status | undefined, id: string, y: number | undefined) {
    const list = lane && root?.querySelector<HTMLElement>(`[data-lane="${lane}"] [data-lane-cards]`)
    if (!list || y === undefined) return update(null)
    const top = list.getBoundingClientRect().top
    const slots = [...list.querySelectorAll<HTMLElement>(':scope > [data-card-slot]')].filter(
      (slot) => slot.dataset.cardSlot !== id,
    )
    for (const slot of slots) {
      const rect = slot.getBoundingClientRect()
      if (y < rect.top + rect.height / 2)
        return update({ lane, before: slot.dataset.cardSlot!, y: Math.round(rect.top - top - halfGap) })
    }
    const last = slots.at(-1)?.getBoundingClientRect()
    update({ lane, before: null, y: last ? Math.round(last.bottom - top + halfGap) : 0 })
  }

  /** The place as it stands, then forgets it: for the end of a drag. */
  function take() {
    const place = current.current
    update(null)
    return place
  }

  return { drop, track, take }
}
