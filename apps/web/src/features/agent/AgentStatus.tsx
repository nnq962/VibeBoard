import { useRef, useState } from 'react'
import type { ActivityEvent, AgentSession, Task } from '@vibeboard/contracts'
import { ActorName, isAgent } from '@/components/app/ActorName'
import { MotionIcon } from '@/components/app/MotionIcon'
import { eventSummary } from '@/components/app/event-summary'
import { Button } from '@/components/ui/button'
import { Popover, PopoverContent, PopoverTitle, PopoverTrigger } from '@/components/ui/popover'
import { FolderIcon } from '@/icons'
import { timeAgo } from '@/lib/time'
import { cn } from '@/lib/utils'

/** The task an Agent most recently moved into progress, if it is still there. */
function currentTask(actor: string, tasks: Task[]) {
  return tasks
    .filter((task) => task.status === 'in_progress' && task.updatedBy === actor)
    .toSorted((a, b) => b.updatedAt.localeCompare(a.updatedAt))[0]
}

function folderName(path: string) {
  return path.split(/[\\/]/).filter(Boolean).at(-1) ?? path
}

function StatusDot({ online }: { online: boolean }) {
  return (
    <span aria-hidden className="relative flex size-2 shrink-0">
      {online && (
        <span className="absolute inline-flex size-full rounded-full bg-emerald-500 opacity-60 [animation-duration:2s] motion-safe:animate-ping" />
      )}
      <span
        className={cn('relative inline-flex size-2 rounded-full', online ? 'bg-emerald-500' : 'bg-muted-foreground/40')}
      />
    </span>
  )
}

/**
 * Header summary of the Agents: who is connected through MCP and what they are working on, or when one was last seen.
 * Opens a panel with every session and the latest Agent activity; each task in it opens the task.
 */
export function AgentStatus({
  agents,
  activity,
  tasks,
  onOpenTask,
  onGuide,
}: {
  agents: AgentSession[]
  activity: ActivityEvent[]
  tasks: Task[]
  onOpenTask: (id: string, trigger: HTMLElement | null) => void
  onGuide: (trigger: HTMLElement | null) => void
}) {
  const [open, setOpen] = useState(false)
  const trigger = useRef<HTMLButtonElement>(null)
  const recent = activity.filter((event) => isAgent(event.actor)).slice(0, 6)
  const online = agents.length > 0
  const working = agents.some((agent) => currentTask(agent.actor, tasks))
  const single = agents.length === 1 ? agents[0] : undefined
  const singleTask = single && currentTask(single.actor, tasks)
  const label = single
    ? singleTask
      ? `${single.actor} đang làm ${singleTask.id}`
      : `${single.actor} đã kết nối`
    : online
      ? `${agents.length} Agent đang kết nối`
      : recent[0]
        ? `${recent[0].actor} hoạt động ${timeAgo(recent[0].createdAt)}`
        : 'Chưa có Agent'

  function go(action: () => void) {
    setOpen(false)
    action()
  }

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger
        ref={trigger}
        render={<Button variant="ghost" size="sm" className="max-w-64 min-w-0 gap-2 px-2 text-muted-foreground" />}
        aria-label={'Trạng thái Agent: ' + label}
      >
        {online ? (
          <MotionIcon
            name="sparks"
            mode={working ? 'loop' : 'still'}
            className="size-4 text-emerald-600 dark:text-emerald-400"
          />
        ) : (
          <StatusDot online={false} />
        )}
        <span className={cn('hidden truncate sm:inline', online && 'text-foreground')}>{label}</span>
      </PopoverTrigger>
      <PopoverContent
        align="end"
        inert={!open}
        aria-hidden={!open || undefined}
        className="w-80 max-w-[calc(100vw-2rem)] gap-4 p-4"
      >
        <PopoverTitle>Agent</PopoverTitle>
        <section className="grid gap-2">
          <h3 className="text-xs font-medium text-muted-foreground">Đang kết nối qua MCP</h3>
          {online ? (
            <ul className="grid gap-2.5">
              {agents.map((agent) => {
                const task = currentTask(agent.actor, tasks)
                return (
                  <li key={agent.sessionId} className="grid gap-1 text-sm">
                    <div className="flex min-w-0 items-center gap-2">
                      <StatusDot online />
                      <ActorName actor={agent.actor} />
                      {agent.client && <span className="truncate text-xs text-muted-foreground">{agent.client}</span>}
                      <span className="ml-auto shrink-0 text-xs text-muted-foreground">
                        {timeAgo(agent.connectedAt)}
                      </span>
                    </div>
                    {agent.cwd && (
                      <span
                        className="flex min-w-0 items-center gap-1.5 pl-4 text-xs text-muted-foreground"
                        title={agent.cwd}
                      >
                        <FolderIcon aria-hidden className="size-3.5 shrink-0" />
                        <span className="truncate font-mono">{folderName(agent.cwd)}</span>
                      </span>
                    )}
                    {task && (
                      <button
                        type="button"
                        className="ml-4 min-w-0 truncate text-left text-xs underline-offset-2 hover:underline"
                        onClick={() => go(() => onOpenTask(task.id, trigger.current))}
                      >
                        Đang làm <span className="font-mono">{task.id}</span> · {task.title}
                      </button>
                    )}
                  </li>
                )
              })}
            </ul>
          ) : (
            <div className="grid justify-items-start gap-2 text-sm text-muted-foreground">
              <p>Chưa có Agent nào kết nối. Agent cần cài MCP vibeboard để hiện ở đây.</p>
              <Button size="sm" variant="outline" onClick={() => go(() => onGuide(trigger.current))}>
                Cách kết nối
              </Button>
            </div>
          )}
        </section>
        <section className="grid gap-2 border-t pt-3">
          <h3 className="text-xs font-medium text-muted-foreground">Hoạt động gần đây</h3>
          {recent.length ? (
            <ul className="-mx-2 grid">
              {recent.map((event) => (
                <li key={event.id}>
                  <button
                    type="button"
                    className="grid w-full min-w-0 gap-0.5 rounded-md px-2 py-1.5 text-left text-sm hover:bg-muted focus-visible:bg-muted focus-visible:outline-none"
                    onClick={() => go(() => onOpenTask(event.taskId, trigger.current))}
                  >
                    <span className="flex min-w-0 items-baseline gap-1.5">
                      <ActorName actor={event.actor} />
                      <time dateTime={event.createdAt} className="ml-auto shrink-0 text-xs text-muted-foreground">
                        {timeAgo(event.createdAt)}
                      </time>
                    </span>
                    <span className="line-clamp-2 text-muted-foreground">{eventSummary(event)}</span>
                    <span className="truncate text-xs text-muted-foreground">
                      <span className="font-mono">{event.taskId}</span> · {event.taskTitle}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-muted-foreground">Chưa có hoạt động nào của Agent.</p>
          )}
        </section>
      </PopoverContent>
    </Popover>
  )
}
