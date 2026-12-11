import { useId, useState, type PointerEvent } from 'react'

export interface UsagePoint {
  at: string
  value: number
}

const time = new Intl.DateTimeFormat('vi', { timeStyle: 'medium' })
const width = 300
const height = 72

/** The next round number at or above `value`: 1, 2 or 5 times a power of ten. */
function roundUp(value: number) {
  const power = 10 ** Math.floor(Math.log10(Math.max(value, 1)))
  return [1, 2, 5, 10].map((n) => n * power).find((n) => n >= value)!
}

/** One measure over the last minutes as a line from zero, with the value under the pointer. */
export function UsageChart({
  title,
  points,
  format,
  least,
}: {
  title: string
  points: UsagePoint[]
  format: (value: number) => string
  /** The scale goes at least this far, so a flicker near zero does not look like a storm. */
  least: number
}) {
  const titleId = useId()
  const [hover, setHover] = useState<number | null>(null)
  const top = roundUp(Math.max(least, ...points.map((point) => point.value)))
  const x = (index: number) => (points.length > 1 ? (index / (points.length - 1)) * width : width)
  const y = (value: number) => height - (value / top) * height
  const line = points.map((point, index) => `${x(index).toFixed(1)},${y(point.value).toFixed(1)}`).join(' ')
  const picked = hover === null ? undefined : points[Math.min(hover, points.length - 1)]
  const shown = picked ?? points.at(-1)
  const values = points.map((point) => point.value)

  function track(event: PointerEvent<HTMLDivElement>) {
    const box = event.currentTarget.getBoundingClientRect()
    const share = (event.clientX - box.left) / box.width
    setHover(Math.max(0, Math.min(points.length - 1, Math.round(share * (points.length - 1)))))
  }

  return (
    <figure aria-labelledby={titleId} className="grid min-w-0 gap-2 rounded-xl border bg-card p-4">
      <figcaption className="flex items-baseline justify-between gap-3">
        <span id={titleId} className="text-sm font-medium">
          {title}
        </span>
        <span className="text-xs text-muted-foreground tabular-nums">
          {picked ? time.format(new Date(picked.at)) : 'bây giờ'}
        </span>
      </figcaption>
      <p className="text-2xl font-semibold tracking-tight tabular-nums">{shown ? format(shown.value) : '…'}</p>
      <div className="relative h-[72px] touch-pan-y" onPointerMove={track} onPointerLeave={() => setHover(null)}>
        <svg
          viewBox={`0 0 ${width} ${height}`}
          preserveAspectRatio="none"
          className="size-full overflow-visible"
          role="img"
          aria-label={
            values.length
              ? `${title} trong ${points.length} lần đo gần nhất: thấp nhất ${format(Math.min(...values))}, cao nhất ${format(Math.max(...values))}`
              : title
          }
        >
          <line x1="0" x2={width} y1={height} y2={height} className="stroke-border" vectorEffect="non-scaling-stroke" />
          {points.length > 1 && (
            <>
              <polygon
                points={`0,${height} ${line} ${width},${height}`}
                className="fill-sky-600/10 dark:fill-sky-400/10"
              />
              <polyline
                points={line}
                fill="none"
                strokeWidth="2"
                strokeLinejoin="round"
                strokeLinecap="round"
                vectorEffect="non-scaling-stroke"
                className="stroke-sky-600 dark:stroke-sky-400"
              />
            </>
          )}
        </svg>
        {picked && hover !== null && (
          <>
            <span
              aria-hidden
              className="pointer-events-none absolute inset-y-0 w-px bg-foreground/25"
              style={{ left: (x(Math.min(hover, points.length - 1)) / width) * 100 + '%' }}
            />
            <span
              aria-hidden
              className="pointer-events-none absolute size-2.5 -translate-1/2 rounded-full bg-sky-600 ring-2 ring-card dark:bg-sky-400"
              style={{
                left: (x(Math.min(hover, points.length - 1)) / width) * 100 + '%',
                top: y(picked.value),
              }}
            />
          </>
        )}
      </div>
      <div className="flex justify-between text-[11px] text-muted-foreground tabular-nums">
        <span>{points[0] ? time.format(new Date(points[0].at)) : ''}</span>
        <span>thang 0–{format(top)}</span>
      </div>
    </figure>
  )
}
