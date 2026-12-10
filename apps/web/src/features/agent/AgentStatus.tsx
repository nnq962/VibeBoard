import { useRef, useState } from 'react'
import type { ActivityEvent, AgentSession, Task } from '@vibeboard/contracts'
import { ActorName, isAgent } from '@/components/app/ActorName'
import { AgentAvatar } from '@/components/app/AgentAvatar'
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

/** One Agent with all its open sessions (a tool open in two folders is two sessions) and the task it is on. */
interface AgentGroup {
  actor: string
  sessions: AgentSession[]
  task: Task | undefined
}

/** Sessions grouped by Agent name: Agents on a task first, then by name. */
function groupAgents(agents: AgentSession[], tasks: Task[]): AgentGroup[] {
  const byActor = new Map<string, AgentSession[]>()
  for (const agent of agents) byActor.set(agent.actor, [...(byActor.get(agent.actor) ?? []), agent])
  return [...byActor]
    .map(([actor, sessions]) => ({
      actor,
      sessions: sessions.toSorted((a, b) => a.connectedAt.localeCompare(b.connectedAt)),
      task: currentTask(actor, tasks),
    }))
    .toSorted((a, b) => Number(!a.task) - Number(!b.task) || a.actor.localeCompare(b.actor))
}

/** Up to three overlapping initials, then "+n". */
function AvatarStack({ groups }: { groups: AgentGroup[] }) {
  const shown = groups.slice(0, 3)
  return (
    <span aria-hidden className="flex shrink-0 items-center">
      {shown.map((group, index) => (
        <AgentAvatar
          key={group.actor}
          actor={group.actor}
          className={cn('ring-2 ring-background', index > 0 && '-ml-1.5')}
        />
      ))}
      {groups.length > 3 && (
        <span className="-ml-1.5 inline-grid h-5 min-w-5 place-items-center rounded-full bg-muted px-1 text-[10px] font-semibold text-muted-foreground ring-2 ring-background">
          +{groups.length - 3}
        </span>
      )}
    </span>
  )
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
  const groups = groupAgents(agents, tasks)
  const busy = groups.filter((group) => group.task).length
  const single = groups.length === 1 ? groups[0] : undefined
  const label = single
    ? single.task
      ? `${single.actor} đang làm ${single.task.id}`
      : `${single.actor} đã kết nối`
    : online
      ? busy
        ? `${groups.length} Agent · ${busy} đang làm`
        : `${groups.length} Agent đã kết nối`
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
        {single ? (
          <MotionIcon name="sparks" mode="loop" className="size-4 text-emerald-600 dark:text-emerald-400" />
        ) : online ? (
          <AvatarStack groups={groups} />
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
          <h3 className="text-xs font-medium text-muted-foreground">
            Đang kết nối qua MCP{groups.length > 1 && ` · ${groups.length} Agent`}
          </h3>
          {online ? (
            // Many Agents scroll inside the panel rather than push it off screen.
            <ul className="-mr-2 grid max-h-[min(22rem,45vh)] gap-3 overflow-y-auto pr-2">
              {groups.map(({ actor, sessions, task }) => {
                const client = [...new Set(sessions.map((s) => s.client).filter(Boolean))].join(', ')
                return (
                  <li key={actor} data-agent={actor} className="grid gap-1 text-sm">
                    <div className="flex min-w-0 items-center gap-2">
                      <span className="relative shrink-0">
                        <AgentAvatar actor={actor} />
                        <span
                          aria-hidden
                          className="absolute -right-0.5 -bottom-0.5 size-2 rounded-full bg-emerald-500 ring-2 ring-popover"
                        />
                      </span>
                      <span className="truncate font-medium">{actor}</span>
                      {client && <span className="truncate text-xs text-muted-foreground">{client}</span>}
                      <span className="ml-auto shrink-0 text-xs text-muted-foreground">
                        {sessions.length > 1 ? `${sessions.length} phiên` : timeAgo(sessions[0]!.connectedAt)}
                      </span>
                    </div>
                    <div className="grid gap-0.5 pl-7">
                      {sessions
                        .filter((session) => session.cwd)
                        .map((session) => (
                          <span
                            key={session.sessionId}
                            className="flex min-w-0 items-center gap-1.5 text-xs text-muted-foreground"
                            title={session.cwd}
                          >
                            <FolderIcon aria-hidden className="size-3.5 shrink-0" />
                            <span className="truncate font-mono">{folderName(session.cwd)}</span>
                          </span>
                        ))}
                      {task ? (
                        <button
                          type="button"
                          className="min-w-0 truncate text-left text-xs text-sky-700 underline-offset-2 hover:underline dark:text-sky-300"
                          onClick={() => go(() => onOpenTask(task.id, trigger.current))}
                        >
                          Đang làm <span className="font-mono">{task.id}</span> · {task.title}
                        </button>
                      ) : (
                        <span className="text-xs text-muted-foreground">Chưa nhận việc</span>
                      )}
                    </div>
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
