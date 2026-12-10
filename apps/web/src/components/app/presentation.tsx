import { Badge } from '@/components/ui/badge'
import { cn } from '@/lib/utils'
import type { Assignee, Priority, ProjectColor, Status } from '@vibeboard/contracts'
import {
  AgentIcon,
  CheckIcon,
  ClockIcon,
  HighIcon,
  LowIcon,
  NormalIcon,
  ReviewIcon,
  TodoIcon,
  UnassignedIcon,
  UserIcon,
} from '@/icons'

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

export function ProjectSwatch({ color }: { color: ProjectColor }) {
  return <span aria-hidden className={'size-2 shrink-0 rounded-full ' + swatches[color]} />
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
const priorityIcons = { low: LowIcon, normal: NormalIcon, high: HighIcon }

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

export function Owner({ assignee }: { assignee: Assignee }) {
  return (
    <span className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
      <OwnerMark assignee={assignee} />
      {assigneeNames[assignee]}
    </span>
  )
}

export function PriorityMark({ priority }: { priority: Priority }) {
  const Icon = priorityIcons[priority]
  return <Icon className={cn('size-3.5 shrink-0', priority === 'high' && 'text-rose-800 dark:text-rose-200')} />
}

export function PriorityTag({ priority }: { priority: Priority }) {
  return (
    <Badge
      variant={priority === 'high' ? 'secondary' : 'outline'}
      data-priority={priority}
      className={priority === 'high' ? tones.rose : undefined}
      aria-label={'Ưu tiên ' + priorityNames[priority]}
    >
      <PriorityMark priority={priority} />
      {priorityNames[priority]}
    </Badge>
  )
}
