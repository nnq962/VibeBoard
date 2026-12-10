import type { Project } from '@vibeboard/contracts'
import { ThemeToggle } from '@/components/app/ThemeToggle'
import { Separator } from '@/components/ui/separator'
import { SidebarTrigger, useSidebar } from '@/components/ui/sidebar'
import { FolderIcon, ListIcon } from '@/icons'
import { version } from '../../../package.json'

/** Top bar: sidebar toggle, breadcrumb for the current scope and the theme switch. */
export function WorkspaceBar({ project }: { project?: Project }) {
  const { isMobile, state, openMobile } = useSidebar()
  return (
    <header className="flex h-14 shrink-0 items-center gap-3 border-b px-4 sm:px-6">
      <SidebarTrigger aria-label="Bật/tắt thanh bên" aria-expanded={isMobile ? openMobile : state === 'expanded'} />
      <Separator orientation="vertical" className="data-vertical:h-4 data-vertical:self-center" />
      <div className="flex min-w-0 items-center gap-2.5 text-sm text-muted-foreground">
        {project ? (
          <>
            <FolderIcon className="size-4 shrink-0" />
            <span>Dự án</span>
            <span aria-hidden className="opacity-50">
              /
            </span>
            <span className="truncate font-mono text-xs text-foreground">{project.id}</span>
          </>
        ) : (
          <>
            <ListIcon className="size-4" />
            <span>Công việc</span>
          </>
        )}
      </div>
      <div className="ml-auto flex shrink-0 items-center gap-2">
        <span className="font-mono text-xs text-muted-foreground md:hidden" title="Phiên bản web">
          v{version}
        </span>
        <ThemeToggle />
      </div>
    </header>
  )
}
