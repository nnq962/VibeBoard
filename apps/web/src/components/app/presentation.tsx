import { Badge } from '@/components/ui/badge'
import { cn } from '@/lib/utils'
import { shortDate } from '@/lib/time'
import { isAgent } from './ActorName'
import { AgentAvatar, type MascotState } from './AgentAvatar'
import type { Assignee, Priority, ProjectColor, Status } from '@vibeboard/contracts'
import { AgentIcon, CheckIcon, ClockIcon, FolderIcon, ReviewIcon, TodoIcon, UnassignedIcon, UserIcon } from '@/icons'

export const statusNames = {
  todo: 'Cần làm',
  in_progress: 'Đang làm',
  review: 'Chờ duyệt',
  done: 'Hoàn tất',
} satisfies Record<Status, string>
export const assigneeNames = { unassigned: 'Chưa gán', me: 'Tôi', agent: 'Agent' } satisfies Record<Assignee, string>
export const priorityNames = { low: 'Thấp', normal: 'Thường', high: 'Cao' } satisfies Record<Priority, string>
export const colorNames = {
  neutral: 'Trung tính',
  blue: 'Xanh dương',
  teal: 'Xanh ngọc',
  orange: 'Hổ phách',
  rose: 'Hồng',
  violet: 'Tím',
} satisfies Record<ProjectColor, string>
const swatches = {
  neutral: 'bg-neutral-500',
  blue: 'bg-blue-500',
  teal: 'bg-teal-500',
  orange: 'bg-amber-500',
  rose: 'bg-rose-500',
  violet: 'bg-violet-500',
} satisfies Record<ProjectColor, string>

/** A color sample, for picking a color or marking a label. Projects use ProjectMark. */
export function ProjectSwatch({ color }: { color: ProjectColor }) {
  return <span aria-hidden className={'size-2 shrink-0 rounded-full ' + swatches[color]} />
}

// Tinted fills with a matching icon color, readable in light and dark mode.
const projectTiles = {
  neutral: 'bg-neutral-200/70 text-neutral-700 dark:bg-neutral-800 dark:text-neutral-300',
  blue: 'bg-blue-100 text-blue-700 dark:bg-blue-950 dark:text-blue-300',
  teal: 'bg-teal-100 text-teal-700 dark:bg-teal-950 dark:text-teal-300',
  orange: 'bg-amber-100 text-amber-700 dark:bg-amber-950 dark:text-amber-300',
  rose: 'bg-rose-100 text-rose-700 dark:bg-rose-950 dark:text-rose-300',
  violet: 'bg-violet-100 text-violet-700 dark:bg-violet-950 dark:text-violet-300',
} satisfies Record<ProjectColor, string>

/** A project's folder on a tile in its color: tells projects apart without looking like an unread dot. */
export function ProjectMark({ color, className }: { color: ProjectColor; className?: string }) {
  return (
    <span
      aria-hidden
      data-project-color={color}
      className={cn('inline-grid size-5 shrink-0 place-items-center rounded-md', projectTiles[color], className)}
    >
      <FolderIcon className="size-3.5!" />
    </span>
  )
}

const tones = {
  neutral: 'bg-muted text-neutral-700 dark:text-neutral-300',
  sky: 'bg-sky-100 text-sky-800 dark:bg-sky-950 dark:text-sky-200',
  amber: 'bg-amber-100 text-amber-900 dark:bg-amber-950 dark:text-amber-200',
  green: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200',
  orange: 'bg-orange-100 text-orange-800 dark:bg-orange-950 dark:text-orange-200',
  rose: 'bg-rose-50 text-rose-800 dark:bg-rose-950 dark:text-rose-200',
}

export const statusTones = {
  todo: tones.neutral,
  in_progress: tones.sky,
  review: tones.amber,
  done: tones.green,
} satisfies Record<Status, string>
const statusIcons = { todo: TodoIcon, in_progress: ClockIcon, review: ReviewIcon, done: CheckIcon }
const ownerTones = { unassigned: tones.neutral, me: tones.orange, agent: tones.sky } satisfies Record<Assignee, string>
const ownerIcons = { unassigned: UnassignedIcon, me: UserIcon, agent: AgentIcon }

export function StatusMark({ status }: { status: Status }) {
  const Icon = statusIcons[status]
  return (
    <span aria-hidden className={cn('inline-grid size-5 shrink-0 place-items-center rounded-md', statusTones[status])}>
      <Icon className="size-3.5!" />
    </span>
  )
}

export function StatusTag({ status, className }: { status: Status; className?: string }) {
  const Icon = statusIcons[status]
  return (
    <Badge variant="secondary" data-status={status} className={cn(statusTones[status], className)}>
      <Icon />
      {statusNames[status]}
    </Badge>
  )
}

export function OwnerMark({ assignee }: { assignee: Assignee }) {
  const Icon = ownerIcons[assignee]
  return (
    <span
      aria-hidden
      data-assignee={assignee}
      className={cn('inline-grid size-5 shrink-0 place-items-center rounded-full', ownerTones[assignee])}
    >
      <Icon className="size-3.5!" />
    </span>
  )
}

/** Who the task is assigned to. For an Agent task, `actor` names the Agent that last touched it, e.g. claude. */
export function Owner({ assignee, actor, mascot }: { assignee: Assignee; actor?: string; mascot?: MascotState }) {
  const named = assignee === 'agent' && actor && isAgent(actor)
  return (
    <span className="inline-flex min-w-0 items-center gap-1.5 text-xs text-muted-foreground">
      {named ? <AgentAvatar actor={actor} mascot={mascot} /> : <OwnerMark assignee={assignee} />}
      <span className={cn('truncate', named && 'font-medium text-foreground')}>
        {named ? actor : assigneeNames[assignee]}
      </span>
    </span>
  )
}

/** Marks a task whose Agent waits for the owner's answer; hovering shows the question when given. */
export function QuestionTag({ question }: { question?: string }) {
  return (
    <Badge variant="secondary" className={tones.amber} title={question}>
      Cần bạn trả lời
    </Badge>
  )
}

/** Marks a task the owner sent back from review; `reason` shows on hover. */
export function ReturnedTag({ reason }: { reason: string }) {
  return (
    <Badge variant="secondary" className={tones.rose} title={reason ? 'Lý do: ' + reason : undefined}>
      Bị trả lại
    </Badge>
  )
}

const priorityDots = {
  low: 'bg-sky-600 dark:bg-sky-400',
  normal: 'bg-amber-600 dark:bg-amber-400',
  high: 'bg-rose-600 dark:bg-rose-400',
} satisfies Record<Priority, string>

export function PriorityDot({ priority }: { priority: Priority }) {
  return (
    <span
      aria-hidden
      data-priority-dot={priority}
      className={cn('inline-block size-2 shrink-0 rounded-full', priorityDots[priority])}
    />
  )
}

export function PriorityTag({ priority }: { priority: Priority }) {
  return (
    <Badge
      variant={priority === 'high' ? 'secondary' : 'outline'}
      data-priority={priority}
      className={priority === 'high' ? tones.rose : undefined}
      aria-label={'Ưu tiên ' + priorityNames[priority]}
    >
      <PriorityDot priority={priority} />
      {priorityNames[priority]}
    </Badge>
  )
}

/** A label as a small chip with its color dot. */
export function LabelChip({ name, color }: { name: string; color: ProjectColor }) {
  return (
    <span className="inline-flex max-w-full min-w-0 items-center gap-1 rounded-md border px-1.5 py-px text-[11px] leading-4 text-muted-foreground">
      <ProjectSwatch color={color} />
      <span className="truncate">{name}</span>
    </span>
  )
}

/** A task's due day on a card or in a list: "Hạn 24/12", or "Quá hạn · 24/12" in the warning color. */
export function DueTag({ dueDate, overdue }: { dueDate: string; overdue: boolean }) {
  return (
    <span
      data-overdue={overdue || undefined}
      className={cn(
        'inline-flex shrink-0 items-center rounded-md px-1.5 py-px text-[11px] leading-4 tabular-nums',
        overdue ? tones.rose + ' font-medium' : 'text-muted-foreground',
      )}
      title={'Hạn chót ' + shortDate(dueDate)}
    >
      {overdue ? 'Quá hạn · ' : 'Hạn '}
      {shortDate(dueDate)}
    </span>
  )
}
