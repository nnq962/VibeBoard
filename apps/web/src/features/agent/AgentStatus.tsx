import { useRef, useState } from 'react'
import type { ActivityEvent, AgentSession, Question, Task } from '@vibeboard/contracts'
import { ActorName, isAgent } from '@/components/app/ActorName'
import { AgentAvatar } from '@/components/app/AgentAvatar'
import { eventSummary } from '@/components/app/event-summary'
import { Button } from '@/components/ui/button'
import { Popover, PopoverContent, PopoverTitle, PopoverTrigger } from '@/components/ui/popover'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { AgentIcon } from '@/icons'
import { AgentSessionRow, type AgentGroup } from './AgentSessionRow'
import { timeAgo } from '@/lib/time'
import { cn } from '@/lib/utils'

/** Prefer active work, then the most recent task awaiting a reply. */
function groupAgents(agents: AgentSession[], tasks: Task[], questions: Question[]): AgentGroup[] {
  const waiting = new Set(questions.map((question) => question.taskId))
  const byActor = new Map<string, AgentSession[]>()
  for (const agent of agents) byActor.set(agent.actor, [...(byActor.get(agent.actor) ?? []), agent])
  const candidates = tasks
    .filter((task) => task.status === 'in_progress' && task.assignee === 'agent')
    .toSorted((a, b) => Number(waiting.has(a.id)) - Number(waiting.has(b.id)) || b.updatedAt.localeCompare(a.updatedAt))
  return [...byActor]
    .map(([actor, sessions]) => {
      const task = candidates.find((entry) => entry.updatedBy === actor)
      return {
        actor,
        sessions: sessions.toSorted((a, b) => a.connectedAt.localeCompare(b.connectedAt)),
        task,
        working: !!task && !waiting.has(task.id),
      }
    })
    .toSorted((a, b) => Number(b.working) - Number(a.working) || a.actor.localeCompare(b.actor))
}

/** Up to three Agent logos, then "+n". */
function AvatarStack({ groups }: { groups: AgentGroup[] }) {
  const shown = groups.slice(0, 3)
  return (
    <span aria-hidden className="flex shrink-0 items-center gap-1">
      {shown.map((group) => (
        <AgentAvatar
          key={group.actor}
          actor={group.actor}
          mascot={group.working ? 'working' : 'idle'}
          className="size-4"
        />
      ))}
      {groups.length > 3 && (
        <span className="text-[10px] font-semibold text-muted-foreground">+{groups.length - 3}</span>
      )}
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
  questions,
  tasks,
  onOpenTask,
  onGuide,
}: {
  agents: AgentSession[]
  questions: Question[]
  activity: ActivityEvent[]
  tasks: Task[]
  onOpenTask: (id: string, trigger: HTMLElement | null) => void
  onGuide: (trigger: HTMLElement | null) => void
}) {
  const [open, setOpen] = useState(false)
  const trigger = useRef<HTMLButtonElement>(null)
  const recent = activity.filter((event) => isAgent(event.actor)).slice(0, 6)
  const online = agents.length > 0
  const groups = groupAgents(agents, tasks, questions)
  const busy = groups.filter((group) => group.working).length
  const single = groups.length === 1 ? groups[0] : undefined
  const label = single
    ? single.task
      ? `${single.actor} ${single.working ? 'đang làm' : 'chờ phản hồi'} ${single.task.id}`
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
          <AgentAvatar actor={single.actor} mascot={single.working ? 'working' : 'idle'} />
        ) : online ? (
          <AvatarStack groups={groups} />
        ) : (
          <AgentIcon aria-hidden className="size-4" />
        )}
        <span className={cn('hidden truncate sm:inline', online && 'text-foreground')}>{label}</span>
      </PopoverTrigger>
      <PopoverContent
        align="end"
        inert={!open}
        aria-hidden={!open || undefined}
        sideOffset={8}
        className="w-[22rem] max-w-[calc(100vw-1.25rem)] gap-0 overflow-hidden rounded-xl p-0 shadow-lg"
      >
        <div className="flex items-center justify-between gap-2 px-4 pt-3.5 pb-2.5">
          <PopoverTitle className="text-base font-semibold tracking-tight">Agent</PopoverTitle>
          <span className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
            <span
              aria-hidden
              className={cn('size-1.5 rounded-full', online ? 'bg-emerald-500' : 'bg-muted-foreground/50')}
            />
            {groups.length} kết nối
          </span>
        </div>
        <Tabs defaultValue="sessions" className="min-h-0 gap-0">
          <TabsList aria-label="Trạng thái Agent" className="mx-3 mb-1.5 w-auto shrink-0">
            <TabsTrigger value="sessions" className="text-xs">
              Phiên
            </TabsTrigger>
            <TabsTrigger value="activity" className="text-xs">
              Hoạt động
            </TabsTrigger>
          </TabsList>
          <TabsContent
            value="sessions"
            className="max-h-[min(24rem,calc(var(--available-height,100dvh)-6rem))] overflow-y-auto overscroll-contain"
          >
            {online ? (
              <ul className="divide-y divide-border/60 pb-1">
                {groups.map((group) => (
                  <AgentSessionRow
                    key={group.actor}
                    group={group}
                    onTask={(id) => go(() => onOpenTask(id, trigger.current))}
                  />
                ))}
              </ul>
            ) : (
              <div className="grid justify-items-center gap-2 px-4 py-5">
                <p className="text-sm text-muted-foreground">Chưa có Agent kết nối.</p>
                <Button size="sm" variant="outline" onClick={() => go(() => onGuide(trigger.current))}>
                  Cách kết nối
                </Button>
              </div>
            )}
          </TabsContent>
          <TabsContent
            value="activity"
            className="max-h-[min(24rem,calc(var(--available-height,100dvh)-6rem))] overflow-y-auto overscroll-contain"
          >
            {recent.length ? (
              <ul className="divide-y divide-border/60 px-1.5 pb-1">
                {recent.map((event) => (
                  <li key={event.id}>
                    <button
                      type="button"
                      className="grid w-full min-w-0 gap-1 rounded-md px-2 py-2 text-left hover:bg-muted focus-visible:outline-ring"
                      onClick={() => go(() => onOpenTask(event.taskId, trigger.current))}
                      title={event.taskTitle}
                    >
                      <span className="flex min-w-0 items-center gap-2 text-xs">
                        <ActorName actor={event.actor} mascot="idle" />
                        <span className="shrink-0 font-mono text-muted-foreground">{event.taskId}</span>
                        <time dateTime={event.createdAt} className="ml-auto shrink-0 text-muted-foreground">
                          {timeAgo(event.createdAt)}
                        </time>
                      </span>
                      <span className="truncate text-xs text-muted-foreground">
                        {eventSummary(event)} · {event.taskTitle}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="py-5 text-center text-sm text-muted-foreground">Chưa có hoạt động.</p>
            )}
          </TabsContent>
        </Tabs>
      </PopoverContent>
    </Popover>
  )
}
