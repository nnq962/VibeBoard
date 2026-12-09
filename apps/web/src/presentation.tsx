import type { Assignee, Priority, ProjectColor, Status } from '@vibeboard/contracts'
import { Chip } from '@/components/base/badges/chip'
import { Select, SelectItem } from '@/components/base/select/select'
import { cx } from '@/utils/cx'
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
} from './icons'

export const statusNames = {
  todo: 'Cần làm',
  in_progress: 'Đang làm',
  review: 'Chờ duyệt',
  done: 'Hoàn tất',
} satisfies Record<Status, string>
export const assigneeNames = { unassigned: 'Chưa gán', me: 'Tôi', agent: 'Agent' } satisfies Record<
  Assignee,
  string
>
export const priorityNames = { low: 'Thấp', normal: 'Thường', high: 'Cao' } satisfies Record<
  Priority,
  string
>
export const colorNames = {
  blue: 'Xanh dương',
  teal: 'Xanh ngọc',
  orange: 'Hổ phách',
  rose: 'Hồng',
  violet: 'Tím',
} satisfies Record<ProjectColor, string>
export const projectColorClass: Record<ProjectColor, string> = {
  blue: 'text-status-blue-text',
  teal: 'text-status-cyan-text',
  orange: 'text-status-orange-text',
  rose: 'text-status-rose-text',
  violet: 'text-status-purple-text',
}
export const statusStyle = {
  todo: { icon: TodoIcon, ink: 'text-foreground-icon-secondary', color: 'gray' },
  in_progress: { icon: ClockIcon, ink: 'text-status-blue-text', color: 'blue' },
  review: { icon: ReviewIcon, ink: 'text-status-orange-text', color: 'orange' },
  done: { icon: CheckIcon, ink: 'text-status-lime-text', color: 'lime' },
} as const

export function Choice<K extends string>({
  label,
  value,
  choices,
  onChange,
}: {
  label: string
  value: K
  choices: Record<K, string>
  onChange: (value: K) => void
}) {
  return (
    <Select
      label={label}
      className="w-full min-w-0"
      triggerClassName="w-full justify-between"
      selectedKey={value}
      onSelectionChange={(key) => {
        if (key != null) onChange(key as K)
      }}
    >
      {Object.entries<string>(choices).map(([id, name]) => (
        <SelectItem key={id} id={id} textValue={name}>
          {name}
        </SelectItem>
      ))}
    </Select>
  )
}

export function PriorityTag({ priority }: { priority: Priority }) {
  const Icon = { high: HighIcon, normal: NormalIcon, low: LowIcon }[priority]
  const color = ({ high: 'orange', normal: 'gray', low: 'blue' } as const)[priority]
  return (
    <Chip
      variant="caption"
      color={color}
      className="gap-1 py-0.5"
      aria-label={'Ưu tiên ' + priorityNames[priority]}
    >
      <Icon className="size-3.5" aria-hidden />
      {priorityNames[priority]}
    </Chip>
  )
}

export function Owner({ assignee }: { assignee: Assignee }) {
  const Icon = { me: UserIcon, agent: AgentIcon, unassigned: UnassignedIcon }[assignee]
  const style = {
    me: 'bg-status-cyan-background text-status-cyan-text',
    agent: 'bg-status-blue-background text-status-blue-text',
    unassigned: 'bg-background-tertiary-default text-foreground-icon-secondary',
  }[assignee]
  return (
    <span className="inline-flex items-center gap-1.5 text-caption-1-medium text-text-secondary">
      <span className={cx('grid size-6 shrink-0 place-items-center rounded-full', style)}>
        <Icon className="size-4" aria-hidden />
      </span>
      {assigneeNames[assignee]}
    </span>
  )
}

export function StatusTag({ status }: { status: Status }) {
  const { icon: Icon, color } = statusStyle[status]
  return (
    <Chip color={color} variant="caption" className="gap-1.5">
      <Icon className="size-4" aria-hidden />
      {statusNames[status]}
    </Chip>
  )
}
