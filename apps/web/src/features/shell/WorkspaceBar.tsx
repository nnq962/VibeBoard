import type { ReactNode } from 'react'
import type { Project } from '@vibeboard/contracts'
import { ThemeToggle } from '@/components/app/ThemeToggle'
import { Separator } from '@/components/ui/separator'
import { SidebarTrigger, useSidebar } from '@/components/ui/sidebar'
import { DocsIcon, FolderIcon, ListIcon, SystemIcon } from '@/icons'

/** Top bar: sidebar toggle, breadcrumb for the current scope, `status` (Agents, sync) and the theme switch. */
export function WorkspaceBar({
  project,
  docs,
  system,
  status,
}: {
  project?: Project
  docs?: boolean
  system?: boolean
  status?: ReactNode
}) {
  const { isMobile, state, openMobile } = useSidebar()
  return (
    <header className="flex h-14 shrink-0 items-center gap-3 border-b px-4 sm:px-6">
      <SidebarTrigger aria-label="Bật/tắt thanh bên" aria-expanded={isMobile ? openMobile : state === 'expanded'} />
      <Separator orientation="vertical" className="data-vertical:h-4 data-vertical:self-center" />
      {/* On a narrow screen the place name gives way to the status buttons. */}
      <div className="flex min-w-0 items-center gap-2.5 overflow-hidden text-sm whitespace-nowrap text-muted-foreground">
        {project ? (
          <>
            <FolderIcon className="size-4 shrink-0" />
            <span>Dự án</span>
            <span aria-hidden className="opacity-50">
              /
            </span>
            <span className="truncate font-mono text-xs text-foreground">{project.id}</span>
          </>
        ) : system ? (
          <>
            <SystemIcon className="size-4" />
            <span>Hệ thống</span>
          </>
        ) : docs ? (
          <>
            <DocsIcon className="size-4" />
            <span>Tài liệu</span>
          </>
        ) : (
          <>
            <ListIcon className="size-4" />
            <span>Công việc</span>
          </>
        )}
      </div>
      <div className="ml-auto flex min-w-0 shrink-0 items-center gap-1 sm:shrink sm:gap-2">
        {status}
        <ThemeToggle />
      </div>
    </header>
  )
}
