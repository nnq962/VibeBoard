import { Collapsible } from '@animate-ui/react/primitives/base-ui/collapsible'
import type { AgentSession, Task } from '@vibeboard/contracts'
import { AgentAvatar } from '@/components/app/AgentAvatar'
import { FolderIcon } from '@/icons'
import { timeAgo } from '@/lib/time'

export interface AgentGroup {
  actor: string
  sessions: AgentSession[]
  working: boolean
  task: Task | undefined
}

export function AgentSessionRow({ group, onTask }: { group: AgentGroup; onTask: (id: string) => void }) {
  const { actor, sessions, task } = group
  return (
    <li data-agent={actor}>
      <Collapsible.Root className="grid grid-cols-[2rem_minmax(0,1fr)_auto] items-center gap-x-2.5 px-3.5 py-2">
        <AgentAvatar actor={actor} mascot={group.working ? 'working' : 'idle'} className="size-8 text-xs" />
        <div className="min-w-0">
          <p className="truncate text-sm leading-5 font-semibold" title={actor}>
            {actor}
          </p>
          {task ? (
            <button
              type="button"
              className="block w-full min-w-0 truncate rounded-sm text-left text-xs leading-6 text-teal-800 underline-offset-2 hover:underline focus-visible:outline-ring dark:text-teal-300"
              aria-label={actor + (group.working ? ' đang làm ' : ' chờ phản hồi ') + task.id + ' · ' + task.title}
              title={task.title}
              onClick={() => onTask(task.id)}
            >
              {!group.working && 'Chờ phản hồi · '}
              <span className="font-mono font-medium">{task.id}</span> · {task.title}
            </button>
          ) : (
            <span className="block text-xs leading-6 text-muted-foreground">Chờ việc</span>
          )}
        </div>
        <Collapsible.Trigger
          type="button"
          aria-label={sessions.length + ' phiên của ' + actor}
          className="group flex min-h-8 items-center gap-1.5 rounded-md px-1.5 text-xs text-muted-foreground tabular-nums hover:bg-muted hover:text-foreground focus-visible:outline-ring aria-expanded:bg-muted aria-expanded:text-foreground"
        >
          {sessions.length} phiên
          <span
            aria-hidden
            className="mb-0.5 size-1.5 rotate-45 border-r border-b border-current motion-safe:transition-transform group-aria-expanded:rotate-225"
          />
        </Collapsible.Trigger>
        <Collapsible.Panel className="col-span-full min-w-0">
          <ul aria-label={'Phiên của ' + actor} className="mt-2 grid gap-2 rounded-lg bg-muted/60 px-2.5 py-2">
            {sessions.map((session) => (
              <li key={session.sessionId} className="grid grid-cols-[1rem_minmax(0,1fr)] items-start gap-x-2 text-xs">
                <FolderIcon aria-hidden className="mt-0.5 size-4 text-muted-foreground" />
                <div className="min-w-0">
                  <span className="block font-mono leading-5 wrap-anywhere">{session.cwd || 'Chưa có thư mục'}</span>
                  <span className="text-muted-foreground wrap-anywhere">
                    {session.client && <>{session.client} · </>}
                    <time dateTime={session.connectedAt}>{timeAgo(session.connectedAt)}</time>
                  </span>
                </div>
              </li>
            ))}
          </ul>
        </Collapsible.Panel>
      </Collapsible.Root>
    </li>
  )
}
