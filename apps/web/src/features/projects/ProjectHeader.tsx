import type { Project } from '@vibeboard/contracts'
import { Button } from '@/components/ui/button'
import { Progress } from '@/components/ui/progress'
import { AddIcon, SettingsIcon } from '@/icons'

/** Page title with the task count, progress and the project actions. */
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
  return (
    <header className="flex flex-wrap items-start justify-between gap-x-4 gap-y-3">
      <div className="min-w-0 grow basis-32">
        <h1 className="text-[1.85rem] leading-tight font-semibold tracking-tight wrap-anywhere sm:text-[2rem]">
          {title}
        </h1>
        <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-muted-foreground">
          <span role="status" className="tabular-nums">
            {filteredCount === undefined ? total : `Hiển thị ${filteredCount}/${total}`} công việc
          </span>
          {!review && total > 0 && (
            // The bar and its count wrap as one, so the count never lands on a line by itself.
            <span className="inline-flex items-center gap-2.5 whitespace-nowrap">
              <Progress
                value={done}
                max={total}
                className="w-24 [&_[data-slot=progress-indicator]]:bg-emerald-500 [&_[data-slot=progress-track]]:h-1.5"
                aria-label="Tiến độ hoàn tất"
              />
              <span className="tabular-nums">
                {done}/{total} hoàn tất
              </span>
            </span>
          )}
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
