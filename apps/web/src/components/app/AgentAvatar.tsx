import { cn } from '@/lib/utils'

// Full class names, so Tailwind keeps them. Light fill with dark text, the other way round in dark mode.
const palette = [
  'bg-orange-100 text-orange-800 dark:bg-orange-950 dark:text-orange-200',
  'bg-teal-100 text-teal-800 dark:bg-teal-950 dark:text-teal-200',
  'bg-violet-100 text-violet-800 dark:bg-violet-950 dark:text-violet-200',
  'bg-sky-100 text-sky-800 dark:bg-sky-950 dark:text-sky-200',
  'bg-pink-100 text-pink-800 dark:bg-pink-950 dark:text-pink-200',
  'bg-lime-100 text-lime-800 dark:bg-lime-950 dark:text-lime-200',
  'bg-indigo-100 text-indigo-800 dark:bg-indigo-950 dark:text-indigo-200',
  'bg-amber-100 text-amber-900 dark:bg-amber-950 dark:text-amber-200',
] as const

// Common Agents get colors far apart from each other; any other name gets one from its letters.
const known: Record<string, number> = { claude: 0, codex: 1, cursor: 2, gemini: 3, copilot: 4, windsurf: 5 }

/** The same color for an Agent's name everywhere on the board. */
export function agentTone(actor: string) {
  const key = actor.toLowerCase()
  let hash = 0
  for (const char of key) hash = (hash * 31 + char.charCodeAt(0)) >>> 0
  return palette[known[key] ?? hash % palette.length]!
}

/** A round mark with the Agent's initial in its color, so several Agents tell apart at a glance. */
export function AgentAvatar({ actor, className }: { actor: string; className?: string }) {
  return (
    <span
      aria-hidden
      data-agent-avatar={actor}
      className={cn(
        'inline-grid size-5 shrink-0 place-items-center rounded-full text-[10px] leading-none font-semibold uppercase select-none',
        agentTone(actor),
        className,
      )}
    >
      {[...actor.trim()][0] ?? '?'}
    </span>
  )
}
