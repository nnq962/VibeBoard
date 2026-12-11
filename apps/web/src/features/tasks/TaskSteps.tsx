import type { Task } from '@vibeboard/contracts'
import { Progress } from '@/components/ui/progress'
import { CheckIcon } from '@/icons'
import { cn } from '@/lib/utils'

function progressOf(task: Task) {
  // A server from before steps, still running on an upgraded database, sends none or the stored text.
  const steps = Array.isArray(task.steps) ? task.steps : []
  const done = steps.filter((step) => step.done).length
  // The step being worked on, while the task is.
  const current = task.status === 'in_progress' ? steps.findIndex((step) => !step.done) : -1
  return { steps, done, current }
}

/** A bar and "3/5" for a task an Agent split into steps; hovering names the step being worked on. */
export function StepProgress({ task }: { task: Task }) {
  const { steps, done, current } = progressOf(task)
  if (!steps.length) return null
  return (
    <div
      data-steps
      className="flex items-center gap-2 text-[11px] text-muted-foreground"
      title={current < 0 ? undefined : 'Đang làm: ' + steps[current]!.title}
    >
      <Progress
        value={done}
        max={steps.length}
        locale="vi"
        aria-label="Các bước đã xong"
        getAriaValueText={() => `Đã xong ${done} trên ${steps.length} bước`}
        className="min-w-0 flex-1 [&_[data-slot=progress-indicator]]:bg-emerald-600 dark:[&_[data-slot=progress-indicator]]:bg-emerald-400"
      />
      <span aria-hidden className="shrink-0 tabular-nums">
        {done}/{steps.length}
      </span>
    </div>
  )
}

/** The steps of a task in full, each done, under way or still to do. */
export function TaskSteps({ task }: { task: Task }) {
  const { steps, done, current } = progressOf(task)
  if (!steps.length) return null
  return (
    <section aria-label="Các bước">
      <h3 className="detail-label">
        Các bước{' '}
        <span className="font-normal text-muted-foreground tabular-nums">
          {done}/{steps.length}
        </span>
      </h3>
      <ol className="grid gap-1.5 text-sm">
        {steps.map((step, index) => (
          <li
            key={index}
            aria-current={index === current ? 'step' : undefined}
            className={cn(
              'flex items-start gap-2.5',
              step.done ? 'text-muted-foreground' : index === current && 'font-medium',
            )}
          >
            <span
              aria-hidden
              className={cn(
                'mt-px inline-grid size-5 shrink-0 place-items-center rounded-full border text-[11px] tabular-nums',
                step.done
                  ? 'border-transparent bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200'
                  : index === current
                    ? 'border-transparent bg-sky-100 text-sky-800 dark:bg-sky-950 dark:text-sky-200'
                    : 'text-muted-foreground',
              )}
            >
              {step.done ? <CheckIcon className="size-3.5" /> : index + 1}
            </span>
            <span className="min-w-0 wrap-anywhere">{step.title}</span>
            <span className="sr-only">{step.done ? 'đã xong' : index === current ? 'đang làm' : 'chưa làm'}</span>
          </li>
        ))}
      </ol>
    </section>
  )
}
