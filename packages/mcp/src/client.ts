import { readFile, stat } from 'node:fs/promises'
import { basename, resolve } from 'node:path'
import {
  actorHeader,
  attachmentIds,
  imageLimits,
  imageMarkdown,
  ownerActor,
  sessionHeader,
  type Attachment,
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

/** Larger images, or more of them, would crowd out the Agent's context. */
const maxImages = 8
const maxImageBytes = 3.5 * 1024 * 1024
const uploadTypes = new Map([
  ['png', 'image/png'],
  ['jpg', 'image/jpeg'],
  ['jpeg', 'image/jpeg'],
  ['webp', 'image/webp'],
  ['gif', 'image/gif'],
])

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
    const response = await request(
      path,
      method,
      data === undefined ? undefined : { type: 'application/json', content: JSON.stringify(data) },
    )
    return (response.status === 204 ? undefined : await response.json()) as T
  }

  async function request(
    path: string,
    method = 'GET',
    body?: { type: string; content: string | Uint8Array<ArrayBuffer> },
  ) {
    let response: Response
    try {
      response = await fetch(root + path, {
        method,
        headers: {
          [actorHeader]: actor,
          ...(sessionId ? { [sessionHeader]: sessionId } : {}),
          ...(body ? { 'Content-Type': body.type } : {}),
        },
        body: body?.content,
      })
    } catch {
      throw new VibeBoardError(
        `Không kết nối được VibeBoard tại ${baseUrl}. Nhờ chủ dự án chạy \`pnpm dev\` hoặc \`pnpm start\` trong thư mục VibeBoard, hoặc kiểm tra biến VIBEBOARD_URL.`,
        0,
      )
    }
    if (!response.ok) {
      const failure = (await response.json().catch(() => ({}))) as {
        error?: string
        issues?: { field: string; message: string }[]
      }
      const issues = failure.issues?.length
        ? ' ' + failure.issues.map((i) => `${i.field}: ${i.message}`).join('; ')
        : ''
      throw new VibeBoardError((failure.error ?? `VibeBoard trả về lỗi ${response.status}.`) + issues, response.status)
    }
    return response
  }

  /** Images a task and its history show, newest last; `left` counts those left out to keep the answer small. */
  async function images({ task, events }: { task: Task; events: TaskEvent[] }) {
    const ids = attachmentIds(task.description, task.result, task.verify, ...events.map((event) => event.body))
    const shown: { id: string; type: string; data: string }[] = []
    for (const id of ids.slice(-maxImages)) {
      const response = await request('/attachments/' + id).catch(() => undefined)
      const data = response && Buffer.from(await response.arrayBuffer())
      if (data && data.length <= maxImageBytes)
        shown.push({ id, type: response.headers.get('content-type') ?? 'image/png', data: data.toString('base64') })
    }
    return { shown, left: ids.length - shown.length }
  }

  /** Uploads image files from this machine and returns the Markdown that shows them. */
  async function upload(paths: string[]) {
    const files = await Promise.all(
      paths.map(async (path) => {
        const file = resolve(path)
        const type = uploadTypes.get(file.toLowerCase().split('.').at(-1)!)
        if (!type) throw new VibeBoardError(`${path} không phải ảnh PNG, JPEG, WebP hoặc GIF.`, 400)
        const info = await stat(file).catch(() => undefined)
        if (!info?.isFile()) throw new VibeBoardError(`Không đọc được ảnh ${path}.`, 400)
        if (info.size > imageLimits.bytes) throw new VibeBoardError(`${path} lớn hơn 10 MB.`, 400)
        return { name: basename(file), type, content: new Uint8Array(await readFile(file)) }
      }),
    )
    const uploaded: string[] = []
    for (const { name, ...body } of files) {
      const response = await request('/attachments?' + new URLSearchParams({ name }), 'POST', body)
      uploaded.push(imageMarkdown((await response.json()) as Attachment))
    }
    return uploaded.join('\n\n')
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

  return { call, withHistory, change, unread, images, upload }
}
