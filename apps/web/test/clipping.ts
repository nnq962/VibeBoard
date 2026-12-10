import type { Page } from 'playwright'

export interface Clip {
  control: string
  side: string
  by: string
}

/**
 * Focuses every visible control on the page in turn and reports the ones whose border or focus ring is cut off by
 * an ancestor that clips its overflow (a scroll area, a collapsing panel). `ring` is how far the focus ring reaches
 * outside the border box, 3px for the shadcn ring-[3px].
 */
export function findClippedControls(page: Page, root = 'body', ring = 3): Promise<Clip[]> {
  return page.evaluate(
    ({ root, ring }) => {
      const controls = [
        ...document.querySelectorAll<HTMLElement>(
          `${root} input:not([type=hidden]), ${root} textarea, ${root} button, ${root} [role=combobox], ${root} a[href]`,
        ),
      ].filter((el) => {
        const r = el.getBoundingClientRect()
        return r.width > 0 && r.height > 0 && getComputedStyle(el).visibility !== 'hidden' && !el.closest('[inert]')
      })
      const describe = (el: Element) =>
        (el.getAttribute('aria-label') ||
          el.getAttribute('name') ||
          el.textContent?.trim().slice(0, 30) ||
          el.tagName.toLowerCase()) + ` <${el.tagName.toLowerCase()}>`
      const clips: { control: string; side: string; by: string }[] = []
      for (const el of controls) {
        el.focus({ preventScroll: true })
        if (document.activeElement !== el) continue
        const box = el.getBoundingClientRect()
        // Keyboard users see the ring, so it must fit whether or not focus-visible applies to this programmatic focus.
        const outset = ring
        for (let parent = el.parentElement; parent && parent !== document.body; parent = parent.parentElement) {
          const style = getComputedStyle(parent)
          const clipsX = style.overflowX !== 'visible'
          const clipsY = style.overflowY !== 'visible'
          if (!clipsX && !clipsY) continue
          const area = parent.getBoundingClientRect()
          const left = area.left + parent.clientLeft
          const top = area.top + parent.clientTop
          const right = left + parent.clientWidth
          const bottom = top + parent.clientHeight
          // An element scrolled out of view is not clipped, it is just not in view.
          if (box.right < left || box.left > right || box.bottom < top || box.top > bottom) break
          if (box.left < left - 0.5 || box.right > right + 0.5) {
            // Partly scrolled out sideways (a board lane at the edge): only report when nothing can scroll it into view.
            if (parent.scrollWidth > parent.clientWidth + 1) continue
          }
          const sides: string[] = []
          if (clipsX && box.left - outset < left - 0.5) sides.push('left')
          if (clipsX && box.right + outset > right + 0.5) sides.push('right')
          if (clipsY && box.top - outset < top - 0.5 && parent.scrollTop === 0) sides.push('top')
          if (clipsY && box.bottom + outset > bottom + 0.5 && parent.scrollHeight <= parent.clientHeight + 1)
            sides.push('bottom')
          if (sides.length) {
            const name =
              parent.getAttribute('data-slot') || parent.className.toString().split(' ').slice(0, 3).join('.')
            clips.push({
              control: describe(el),
              side: sides.join('+'),
              by: `<${parent.tagName.toLowerCase()} ${name}>`,
            })
            break
          }
        }
      }
      ;(document.activeElement as HTMLElement | null)?.blur()
      return clips
    },
    { root, ring },
  )
}
