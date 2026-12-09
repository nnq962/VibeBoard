// Adapted from the BoardUI sidebar registry for a local, single-user workspace.
import type { ComponentType, ReactNode } from 'react'
import { cx } from '@/utils/cx'
import { Counter } from '@/components/base/badges/counter'
import { ScrollFade, useScrollFade } from '@/components/foundations/scroll-fade/scroll-fade'

type SidebarIcon = ComponentType<{ className?: string; 'aria-hidden'?: boolean | 'true' | 'false' }>

export interface DashboardNavItem {
  key: string
  label: string
  icon: SidebarIcon
  href: string
  badge?: number
  iconClassName?: string
}

export function DashboardNavRow({
  item,
  selected,
  onSelect,
}: {
  item: DashboardNavItem
  selected: boolean
  onSelect: (key: string) => void
}) {
  const Icon = item.icon
  return (
    <a
      href={item.href}
      aria-current={selected ? 'page' : undefined}
      onClick={(event) => {
        if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
        event.preventDefault()
        onSelect(item.key)
      }}
      className={cx(
        'flex min-h-9 w-full items-center justify-between gap-2 rounded-2lg p-2 text-body-medium outline-none transition-colors focus-visible:ring-2 focus-visible:ring-border-focus-ring',
        selected
          ? 'bg-background-primary-default text-text-primary shadow-card ring-1 ring-inset ring-border-button-default'
          : 'text-text-secondary hover:bg-background-secondary-hover',
      )}
    >
      <span className="flex min-w-0 items-center gap-2.5">
        <Icon
          className={cx(
            'size-5 shrink-0',
            item.iconClassName ??
              (selected ? 'text-foreground-icon-primary' : 'text-foreground-icon-secondary'),
          )}
          aria-hidden
        />
        <span className="truncate">{item.label}</span>
      </span>
      {item.badge != null && item.badge > 0 && <Counter>{item.badge}</Counter>}
    </a>
  )
}

export function DashboardSidebar({
  header,
  children,
  footer,
  className,
}: {
  header: ReactNode
  children: ReactNode
  footer: ReactNode
  className?: string
}) {
  const fade = useScrollFade()
  return (
    <nav
      aria-label="Không gian làm việc"
      className={cx(
        'flex h-full min-h-0 flex-col overflow-hidden rounded-3xl border border-border-button-white bg-background-secondary-default p-1.5 shadow-sidebar',
        className,
      )}
    >
      {header}
      <div className="relative min-h-0 flex-1">
        <div
          className="h-full overflow-y-auto overscroll-contain px-1.5 py-2"
          onScroll={fade.onScroll}
        >
          {children}
        </div>
        <ScrollFade progress={fade.progress} surfaceClassName="from-background-secondary-default" />
      </div>
      {footer}
    </nav>
  )
}
