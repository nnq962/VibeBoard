import type { ReactNode } from 'react'
import type { Project } from '@vibeboard/contracts'
import { ThemeToggle } from '@/components/app/ThemeToggle'
import { Separator } from '@/components/ui/separator'
import { SidebarTrigger, useSidebar } from '@/components/ui/sidebar'
import { DocsIcon, FolderIcon, ListIcon } from '@/icons'

/** Top bar: sidebar toggle, breadcrumb for the current scope, `status` (Agents, sync) and the theme switch. */
export function WorkspaceBar({ project, docs, status }: { project?: Project; docs?: boolean; status?: ReactNode }) {
  const { isMobile, state, openMobile } = useSidebar()
  return (
    <header className="flex h-12 shrink-0 items-center gap-1.5 border-b px-3 sm:gap-2 sm:px-4">
      <SidebarTrigger
        className="size-8 pointer-coarse:size-11"
        aria-label="Bật/tắt thanh bên"
        aria-expanded={isMobile ? openMobile : state === 'expanded'}
      />
      <Separator orientation="vertical" className="data-vertical:h-4 data-vertical:self-center" />
      {/* On a narrow screen the place name gives way to the status buttons. */}
      <div className="flex min-w-0 items-center gap-2 overflow-hidden text-sm whitespace-nowrap text-muted-foreground">
        {project ? (
          <>
            <FolderIcon className="size-4 shrink-0" />
            <span className="truncate font-mono text-xs text-foreground" title={project.name}>
              <span className="sr-only">Dự án </span>
              {project.id}
            </span>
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
      <div className="ml-auto flex shrink-0 items-center gap-0.5 sm:gap-1">
        {status}
        <ThemeToggle />
      </div>
    </header>
  )
}
