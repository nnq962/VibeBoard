import type { Question, Task } from '@vibeboard/contracts'
import { api } from '@/lib/api'

/** Approve a task under review. Fails with 409 if it changed since `task` was read. */
export function approveTask(task: Task) {
  return api<Task>('/tasks/' + task.id, 'PATCH', { status: 'done', expectedVersion: task.version })
}

/** Send a task back to in progress with the reason saved in its history for the Agent to read. */
export function returnTask(task: Task, reason: string) {
  return api<Task>('/tasks/' + task.id, 'PATCH', {
    status: 'in_progress',
    comment: reason,
    expectedVersion: task.version,
  })
}

/** Answer what an Agent asked; its other questions on the task stay open. */
export function answerQuestion(question: Question, answer: string) {
  return api('/tasks/' + question.taskId + '/comments', 'POST', { body: answer, answerTo: question.id })
}

/** The check both the drawer and the inbox apply to a return reason; empty means it is fine. */
export function reasonError(reason: string, limit: number, missing = 'Nhập nội dung bình luận.') {
  const body = reason.trim()
  if (!body) return missing
  return body.length > limit ? 'Nội dung tối đa 8.000 ký tự.' : ''
}
