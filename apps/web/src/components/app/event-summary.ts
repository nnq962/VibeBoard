import type { Task, TaskChange, TaskEvent } from '@vibeboard/contracts'
import { shortDate } from '@/lib/time'
import { assigneeNames, priorityNames, statusNames } from './presentation'

/** What a change did, in a few words. Milestones and labels are recorded by name, '' meaning none. */
function describe(change: TaskChange): string {
  switch (change.field) {
    case 'status':
      return `chuyển từ ${statusNames[change.from as Task['status']]} sang ${statusNames[change.to as Task['status']]}`
    case 'assignee':
      return `giao cho ${assigneeNames[change.to as Task['assignee']]}`
    case 'priority':
      return `đổi ưu tiên sang ${priorityNames[change.to as Task['priority']]}`
    case 'title':
      return 'đổi tiêu đề'
    case 'description':
      return 'sửa mô tả'
    case 'result':
      return 'cập nhật kết quả'
    case 'verify':
      return 'sửa cách kiểm tra'
    case 'milestone':
      if (!change.to) return `bỏ khỏi mốc ${change.from}`
      return change.from ? `chuyển từ mốc ${change.from} sang ${change.to}` : `đưa vào mốc ${change.to}`
    case 'labels':
      return change.to ? `đổi nhãn thành ${change.to}` : 'gỡ hết nhãn'
    case 'dueDate':
      if (!change.to) return 'bỏ hạn chót'
      return change.from
        ? `dời hạn chót từ ${shortDate(change.from)} sang ${shortDate(change.to)}`
        : `đặt hạn chót ${shortDate(change.to)}`
  }
}

/** One line for a history entry, e.g. "đã chuyển từ Đang làm sang Chờ duyệt". */
export function eventSummary(event: TaskEvent) {
  if (event.kind === 'created') return 'đã tạo công việc'
  if (event.kind === 'comment') return event.question ? 'cần bạn trả lời' : 'đã bình luận'
  // Entries brought in from an export may carry no detail of what changed.
  if (!event.changes.length) return 'đã cập nhật công việc'
  return 'đã ' + event.changes.map(describe).join(', ')
}
