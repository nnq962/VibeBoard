import {
  actorHeader,
  ownerActor,
  sessionHeader,
  type Task,
  type TaskChange,
  type TaskEvent,
} from '@vibeboard/contracts'

export interface ClientOptions {
  /** Where VibeBoard runs, without /api. */
  baseUrl: string
  /** Name recorded in task history for every change this client makes. */
  actor: string
  /** This Agent session, so the board knows which one is working on a task. */
  sessionId?: string
}

/** A failed VibeBoard request. `status` is the HTTP status, or 0 when the board could not be reached. */
export class VibeBoardError extends Error {
  readonly status: number
  constructor(message: string, status: number) {
    super(message)
    this.status = status
  }
}

/** Owner edits that change what is being asked for, so the Agent has to read them like a comment. */
const requirements = new Map<TaskChange['field'], string>([
  ['title', 'tiêu đề'],
  ['description', 'mô tả'],
  ['verify', 'cách kiểm tra'],
])

const edited = (event: TaskEvent) => event.changes.flatMap(({ field }) => requirements.get(field) ?? [])

/** Owner feedback as text for the Agent: one line per comment or edit, oldest first. */
export function feedbackText(events: TaskEvent[]) {
  return events
    .map((event) => {
      const fields = edited(event)
      const parts = [...(fields.length ? [`(đã sửa ${fields.join(', ')})`] : []), ...(event.body ? [event.body] : [])]
      return `- ${event.createdAt}: ${parts.join(' ')}`
    })
    .join('\n')
}

/** HTTP client for the VibeBoard API with messages written for an Agent to act on. */
export function createClient({ baseUrl, actor, sessionId }: ClientOptions) {
  const root = baseUrl.replace(/\/+$/, '') + '/api'

  /** The newest history entry of each task that this session has been shown. */
  const read = new Map<string, number>()

  async function call<T>(path: string, method = 'GET', data?: unknown): Promise<T> {
    let response: Response
    try {
      response = await fetch(root + path, {
        method,
        headers: {
          [actorHeader]: actor,
          ...(sessionId ? { [sessionHeader]: sessionId } : {}),
          ...(data === undefined ? {} : { 'Content-Type': 'application/json' }),
        },
        body: data === undefined ? undefined : JSON.stringify(data),
      })
    } catch {
      throw new VibeBoardError(
        `Không kết nối được VibeBoard tại ${baseUrl}. Nhờ chủ dự án chạy \`pnpm dev\` hoặc \`pnpm start\` trong thư mục VibeBoard, hoặc kiểm tra biến VIBEBOARD_URL.`,
        0,
      )
    }
    if (!response.ok) {
      const body = (await response.json().catch(() => ({}))) as {
        error?: string
        issues?: { field: string; message: string }[]
      }
      const issues = body.issues?.length ? ' ' + body.issues.map((i) => `${i.field}: ${i.message}`).join('; ') : ''
      throw new VibeBoardError((body.error ?? `VibeBoard trả về lỗi ${response.status}.`) + issues, response.status)
    }
    return (response.status === 204 ? undefined : await response.json()) as T
  }

  /** A task together with its history, so feedback from the owner is never missed. */
  async function withHistory(id: string) {
    const [task, events] = await Promise.all([
      call<Task>('/tasks/' + id),
      call<TaskEvent[]>('/tasks/' + id + '/events'),
    ])
    read.set(task.id, Math.max(read.get(task.id) ?? 0, events.at(-1)?.id ?? 0))
    return { task, events }
  }

  /** PATCH with the version just read, so a change made meanwhile is reported instead of overwritten. */
  async function change(id: string, changes: Record<string, unknown>, expectedVersion?: number) {
    const version = expectedVersion ?? (await call<Task>('/tasks/' + id)).version
    try {
      return await call<Task>('/tasks/' + id, 'PATCH', { ...changes, expectedVersion: version })
    } catch (error) {
      if (error instanceof VibeBoardError && error.status === 409) {
        const latest = await withHistory(id)
        throw new VibeBoardError(
          `${id} vừa được người khác cập nhật (phiên bản ${latest.task.version}). Đọc bản mới dưới đây rồi quyết định có gửi lại không.\n\n` +
            JSON.stringify(latest, null, 2),
          409,
        )
      }
      throw error
    }
  }

  /** What the owner said or asked for on a task since this session last read it. Reading it here does not count. */
  async function unread(id: string) {
    const events = await call<TaskEvent[]>('/tasks/' + id + '/events')
    return events.filter(
      (event) =>
        event.actor === ownerActor &&
        event.id > (read.get(event.taskId) ?? 0) &&
        (event.body !== '' || edited(event).length > 0),
    )
  }

  return { call, withHistory, change, unread }
}
