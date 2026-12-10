import type { Task, TaskChange, TaskEvent } from '@vibeboard/contracts'
import { assigneeNames, priorityNames, statusNames } from './presentation'

function describe(change: TaskChange) {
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
  }
}

/** One line for a history entry, e.g. "đã chuyển từ Đang làm sang Chờ duyệt". */
export function eventSummary(event: TaskEvent) {
  if (event.kind === 'created') return 'đã tạo công việc'
  if (event.kind === 'comment') return 'đã bình luận'
  return 'đã ' + event.changes.map(describe).join(', ')
}
