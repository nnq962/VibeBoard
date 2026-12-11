import type { Project } from '@vibeboard/contracts'
import { AutoHeight } from '@animate-ui/react/primitives/effects/auto-height'
import { transition } from '@animate-ui/react/utils/motion'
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
  const showProgress = !review && total > 0
  const progressLabel = `Đã hoàn tất ${done} trên ${total} công việc`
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
          <AutoHeight initial={false} transition={transition.disclosure} className="mt-1.5">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground sm:text-sm">
              {showProgress && (
                <div className="inline-flex max-w-full items-center gap-2" title={progressLabel}>
                  <Progress
                    value={done}
                    max={total}
                    locale="vi"
                    aria-label="Tiến độ hoàn tất"
                    getAriaValueText={(percent) => progressLabel + ' (' + percent + ')'}
                    className="w-12 shrink sm:w-16 [&_[data-slot=progress-indicator]]:bg-emerald-600 dark:[&_[data-slot=progress-indicator]]:bg-emerald-400"
                  />
                  <span className="whitespace-nowrap" aria-hidden>
                    <span className="font-medium text-foreground tabular-nums">
                      {done}/{total}
                    </span>{' '}
                    công việc
                  </span>
                </div>
              )}
              {(filteredCount !== undefined || !showProgress) && (
                <span role="status">
                  <span className="tabular-nums">
                    {filteredCount === undefined ? total : `Hiển thị ${filteredCount}/${total}`}
                  </span>{' '}
                  công việc
                </span>
              )}
            </div>
          </AutoHeight>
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
