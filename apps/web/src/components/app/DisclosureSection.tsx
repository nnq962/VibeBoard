import { useId, useState, type ReactNode } from 'react'
import { Collapsible } from '@animate-ui/react/primitives/base-ui/collapsible'
import { LowIcon } from '@/icons'

/** Keep fields mounted when folded so drafts and collection editors survive toggling. */
export function DisclosureSection({
  title,
  summary,
  defaultOpen = false,
  forceOpen = false,
  children,
}: {
  title: string
  summary?: string
  defaultOpen?: boolean
  forceOpen?: boolean
  children: ReactNode
}) {
  const summaryId = useId()
  const [open, setOpen] = useState(defaultOpen || forceOpen)
  // A revealed error stays in view while the owner fixes it.
  if (forceOpen && !open) setOpen(true)
  return (
    <Collapsible.Root open={open || forceOpen} onOpenChange={setOpen} render={<section />} className="min-w-0 border-t">
      <h3>
        <Collapsible.Trigger
          aria-label={title}
          aria-describedby={summary ? summaryId : undefined}
          className="group flex min-h-14 w-full items-center gap-3 rounded py-3 text-left"
        >
          <span className="grid min-w-0 flex-1 gap-1">
            <span className="text-base leading-snug font-semibold">{title}</span>
            {summary && (
              <span id={summaryId} className="text-xs leading-relaxed font-normal wrap-anywhere text-muted-foreground">
                {summary}
              </span>
            )}
          </span>
          <LowIcon className="size-4 shrink-0 text-muted-foreground group-aria-expanded:rotate-180 motion-safe:transition-transform motion-safe:duration-350" />
        </Collapsible.Trigger>
      </h3>
      <Collapsible.Panel keepMounted className="-mx-1">
        <div className="px-1 pt-1 pb-2">
          <div className="grid min-w-0 gap-4 border-l pl-3 sm:pl-4">{children}</div>
        </div>
      </Collapsible.Panel>
    </Collapsible.Root>
  )
}
