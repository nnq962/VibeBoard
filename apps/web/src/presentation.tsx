import type { Assignee, Priority, ProjectColor, Status } from '@vibeboard/contracts'
import { HStack } from '@astryxdesign/core/HStack'
import { Text } from '@astryxdesign/core/Text'
import { Selector } from '@astryxdesign/core/Selector'
import {
  ArrowDown,
  ArrowUp,
  Bot,
  CheckCheck,
  Circle,
  CircleCheck,
  CircleDashed,
  CircleDot,
  Equal,
  ScanEye,
  UserRound,
  UserRoundMinus,
} from 'lucide-react'

export const statusInfo = {
  todo: { label: 'Cần làm', icon: CircleDashed },
  in_progress: { label: 'Đang làm', icon: CircleDot },
  review: { label: 'Chờ duyệt', icon: ScanEye },
  done: { label: 'Hoàn tất', icon: CircleCheck },
} satisfies Record<Status, unknown>

export const assigneeNames = { unassigned: 'Chưa gán', me: 'Tôi', agent: 'Agent' } satisfies Record<
  Assignee,
  string
>
export const priorityNames = { low: 'Thấp', normal: 'Vừa', high: 'Cao' } satisfies Record<
  Priority,
  string
>
export const colorNames = {
  violet: 'Tím',
  blue: 'Xanh dương',
  teal: 'Xanh ngọc',
  orange: 'Hổ phách',
  rose: 'Hồng',
} satisfies Record<ProjectColor, string>
export const statusNames = Object.fromEntries(
  Object.entries(statusInfo).map(([key, value]) => [key, value.label]),
) as Record<Status, string>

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
  const options = (Object.keys(choices) as K[]).map((value) => ({ value, label: choices[value] }))
  return (
    <Selector
      label={label}
      value={value}
      options={options}
      onChange={(next) => onChange(next as K)}
      width="100%"
    />
  )
}

export function PriorityTag({ priority }: { priority: Priority }) {
  const Icon = { low: ArrowDown, normal: Equal, high: ArrowUp }[priority]
  return (
    <HStack
      className={'priority-tag priority-' + priority}
      gap={1}
      vAlign="center"
      aria-label={'Ưu tiên ' + priorityNames[priority]}
    >
      <Icon size={12} />
      <Text color="inherit">{priorityNames[priority]}</Text>
    </HStack>
  )
}

export function Owner({ assignee }: { assignee: Assignee }) {
  const Icon = { me: UserRound, agent: Bot, unassigned: UserRoundMinus }[assignee]
  return (
    <HStack className={'owner owner-' + assignee} gap={1.5} vAlign="center">
      <Text className="owner-mark">
        <Icon size={13} />
      </Text>
      <Text color="secondary">{assigneeNames[assignee]}</Text>
    </HStack>
  )
}

export function StatusMark({ status }: { status: Status }) {
  const Icon = statusInfo[status]?.icon ?? Circle
  return <Icon size={16} strokeWidth={2} className={'status-ink status-' + status} aria-hidden />
}

export function ProgressSummary({ done, total }: { done: number; total: number }) {
  const percent = total ? Math.round((100 * done) / total) : 0
  return (
    <section className="progress-summary" aria-label="Tiến độ công việc">
      <HStack gap={2} vAlign="center">
        <CheckCheck size={15} />
        <Text color="inherit">Tiến độ hoàn tất</Text>
      </HStack>
      <HStack gap={2} vAlign="end">
        <strong>{percent}%</strong>
        <Text color="inherit">
          {done}/{total} công việc
        </Text>
      </HStack>
      <progress value={percent} max={100} aria-label="Tiến độ hoàn tất" />
    </section>
  )
}
