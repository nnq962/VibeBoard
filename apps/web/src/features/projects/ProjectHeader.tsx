import type { Project } from '@vibeboard/contracts'
import { ProjectMark } from '@/components/app/presentation'
import { Button } from '@/components/ui/button'
import { Progress } from '@/components/ui/progress'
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
          <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground sm:text-sm">
            <span role="status" className="tabular-nums">
              {filteredCount === undefined ? total : `Hiển thị ${filteredCount}/${total}`} công việc
            </span>
            {!review && total > 0 && (
              <span className="inline-flex items-center gap-2 whitespace-nowrap">
                <Progress
                  value={done}
                  max={total}
                  className="w-14 [&_[data-slot=progress-indicator]]:bg-emerald-600 dark:[&_[data-slot=progress-indicator]]:bg-emerald-400"
                  aria-label="Tiến độ hoàn tất"
                />
                <span className="tabular-nums">{done} hoàn tất</span>
              </span>
            )}
          </div>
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
