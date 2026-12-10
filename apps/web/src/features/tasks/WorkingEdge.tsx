import { useIsInView } from '@animate-ui/react/utils/use-is-in-view'
import { usePageVisible } from '@animate-ui/react/utils/use-page-visible'

/** Both strokes share the card's perimeter. pathLength keeps one segment moving uniformly around any shape. */
export function WorkingEdge({ dragging }: { dragging: boolean }) {
  const { ref, isInView } = useIsInView<HTMLSpanElement>(null, { inView: true })
  const visible = usePageVisible()
  return (
    <span ref={ref} aria-hidden className="working-edge">
      <svg width="100%" height="100%" fill="none" stroke="currentColor" focusable="false">
        <rect strokeWidth="1" opacity=".3" />
        <rect
          className={visible && isInView && !dragging ? 'running' : 'paused'}
          pathLength="100"
          strokeWidth="2"
          strokeDasharray="14 86"
          strokeLinecap="round"
        />
      </svg>
    </span>
  )
}
