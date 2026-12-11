import { useState, type ReactNode } from 'react'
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
  const [open, setOpen] = useState(defaultOpen || forceOpen)
  // A revealed error stays in view while the owner fixes it.
  if (forceOpen && !open) setOpen(true)
  return (
    <Collapsible.Root open={open || forceOpen} onOpenChange={setOpen} render={<section />} className="min-w-0 border-t">
      <Collapsible.Trigger className="group flex min-h-12 w-full items-center gap-2 rounded text-left">
        <span className="grid min-w-0 flex-1 gap-0.5 py-2">
          <span className="text-sm font-medium">{title}</span>
          {summary && <span className="text-xs leading-relaxed wrap-anywhere text-muted-foreground">{summary}</span>}
        </span>
        <LowIcon className="size-4 shrink-0 group-aria-expanded:rotate-180 motion-safe:transition-transform motion-safe:duration-350" />
      </Collapsible.Trigger>
      <Collapsible.Panel keepMounted className="-mx-1">
        <div className="grid min-w-0 gap-4 px-1 pt-1 pb-1">{children}</div>
      </Collapsible.Panel>
    </Collapsible.Root>
  )
}
