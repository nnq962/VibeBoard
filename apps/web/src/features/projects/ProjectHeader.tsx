import type { Project } from '@vibeboard/contracts'
import { ProjectMark } from '@/components/app/presentation'
import { Button } from '@/components/ui/button'
import { AddIcon, BoardIcon, ReviewIcon, SettingsIcon } from '@/icons'

/** The current workspace and its progress, with actions kept together at the edge. */
export function ProjectHeader({
  title,
  project,
  review,
  done,
  total,
  filteredCount,
  canAdd,
  onSettings,
  onAdd,
}: {
  title: string
  project?: Project
  review: boolean
  done: number
  total: number
  filteredCount?: number
  canAdd: boolean
  onSettings: () => void
  onAdd: () => void
}) {
  const Icon = review ? ReviewIcon : BoardIcon
  const emblem = 'hidden size-12 shrink-0 place-items-center rounded-xl sm:inline-grid [&_svg]:size-6!'
  const showProgress = !review && filteredCount === undefined && total > 0
  const count =
    filteredCount !== undefined ? `Hiển thị ${filteredCount}/${total}` : showProgress ? `${done}/${total}` : total
  return (
    <header className="flex flex-wrap items-center justify-between gap-4">
      <div className="flex min-w-0 flex-1 items-center gap-3 sm:gap-4">
        {project ? (
          <ProjectMark color={project.color} className={emblem} />
        ) : (
          <span className={emblem + ' bg-muted text-muted-foreground'}>
            <Icon />
          </span>
        )}
        <div className="min-w-0">
          <h1 className="text-2xl leading-tight font-semibold tracking-tight wrap-anywhere sm:text-3xl">{title}</h1>
          <p
            role="status"
            title={showProgress ? `Đã hoàn tất ${done} trên ${total} công việc` : undefined}
            className="mt-1 text-xs text-muted-foreground sm:text-sm"
          >
            {showProgress && <span className="sr-only">Đã hoàn tất </span>}
            <span className="font-medium text-foreground tabular-nums">{count}</span> công việc
          </p>
        </div>
      </div>
      <div className="flex shrink-0 items-center gap-2">
        {project && (
          <Button variant="outline" size="icon" title="Cài đặt dự án" aria-label="Cài đặt dự án" onClick={onSettings}>
            <SettingsIcon />
          </Button>
        )}
        {canAdd && (
          <Button onClick={onAdd} aria-label="Thêm công việc">
            <AddIcon />
            <span className="sm:hidden">Thêm</span>
            <span className="hidden sm:inline">Thêm công việc</span>
          </Button>
        )}
      </div>
    </header>
  )
}
