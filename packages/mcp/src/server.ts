import { resolve, sep } from 'node:path'
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import type { CallToolResult } from '@modelcontextprotocol/sdk/types.js'
import { z } from 'zod'
import {
  actorHeader,
  assignees,
  priorities,
  projectColors,
  statuses,
  taskLimits,
  type Priority,
  type Project,
  type Task,
  type TaskEvent,
} from '@vibeboard/contracts'

export interface Options {
  /** Where VibeBoard runs, without /api. */
  baseUrl: string
  /** Name recorded in task history for every change this server makes. */
  actor: string
}

export class VibeBoardError extends Error {
  readonly status: number
  constructor(message: string, status: number) {
    super(message)
    this.status = status
  }
}

const instructions = `VibeBoard là bảng công việc chung giữa chủ dự án và Agent. Quy trình:
1. Tìm dự án: list_projects với path là thư mục đang làm việc. Nếu chưa có dự án nào khớp, hỏi chủ dự án trước khi tạo.
2. Lấy việc: next_task, hoặc get_task khi được giao một mã cụ thể như WEB-3. Đọc cả events: khi task bị trả lại, góp ý của chủ dự án nằm trong body của các mục cuối.
3. claim_task trước khi bắt tay vào làm. Nếu được yêu cầu một việc chưa có trên bảng, create_task rồi claim_task.
4. Trong lúc làm, add_comment khi cần hỏi chủ dự án hoặc ghi lại quyết định quan trọng.
5. Làm xong thì hand_off với result mô tả đã làm gì và cách kiểm tra (lệnh, đường dẫn, commit, PR). Task chuyển sang review.
Chỉ chủ dự án được duyệt sang done. Khi một thao tác báo xung đột phiên bản, đọc lại task bằng get_task rồi quyết định có gửi lại hay không.`

const priorityRank: Record<Priority, number> = { high: 0, normal: 1, low: 2 }
const taskId = z.string().trim().min(1).describe('Mã công việc, ví dụ WEB-3')
const projectId = z.string().trim().min(1).describe('Mã dự án, ví dụ WEB')
const agentStatuses = statuses.filter((s) => s !== 'done') as ['todo', 'in_progress', 'review']

function brief({ id, projectId, title, status, priority, assignee, version, updatedAt, updatedBy }: Task) {
  return { id, projectId, title, status, priority, assignee, version, updatedAt, updatedBy }
}

function text(value: unknown, note?: string): CallToolResult {
  const body = typeof value === 'string' ? value : JSON.stringify(value, null, 2)
  return { content: [{ type: 'text', text: note ? note + '\n\n' + body : body }] }
}

export function createServer({ baseUrl, actor }: Options) {
  const root = baseUrl.replace(/\/+$/, '') + '/api'

  async function call<T>(path: string, method = 'GET', data?: unknown): Promise<T> {
    let response: Response
    try {
      response = await fetch(root + path, {
        method,
        headers: { [actorHeader]: actor, ...(data === undefined ? {} : { 'Content-Type': 'application/json' }) },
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

  async function withHistory(id: string) {
    const [task, events] = await Promise.all([
      call<Task>('/tasks/' + id),
      call<TaskEvent[]>('/tasks/' + id + '/events'),
    ])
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

  const server = new McpServer({ name: 'vibeboard', version: '1.0.0' }, { instructions })

  function tool<Shape extends z.ZodRawShape>(
    name: string,
    config: { title: string; description: string; inputSchema: Shape; readOnly?: boolean },
    run: (args: z.infer<z.ZodObject<Shape>>) => Promise<CallToolResult>,
  ) {
    server.registerTool(
      name,
      {
        title: config.title,
        description: config.description,
        inputSchema: config.inputSchema,
        annotations: { readOnlyHint: !!config.readOnly, destructiveHint: false, openWorldHint: false },
      },
      // The SDK types the callback per schema; this wrapper only adds error reporting.
      (async (args: z.infer<z.ZodObject<Shape>>) => {
        try {
          return await run(args)
        } catch (error) {
          return {
            isError: true,
            content: [{ type: 'text', text: error instanceof Error ? error.message : String(error) }],
          }
        }
      }) as never,
    )
  }

  tool(
    'list_projects',
    {
      title: 'Liệt kê dự án',
      description:
        'Danh sách dự án với mã, tên, mô tả và repoPath. Truyền path (thư mục đang làm việc) để chỉ lấy dự án có repoPath chứa thư mục đó.',
      inputSchema: { path: z.string().optional().describe('Đường dẫn tuyệt đối của thư mục đang làm việc') },
      readOnly: true,
    },
    async ({ path }) => {
      const projects = await call<Project[]>('/projects')
      if (!path) return text(projects)
      const target = resolve(path)
      const matches = projects
        .filter((p) => p.repoPath && (target === resolve(p.repoPath) || target.startsWith(resolve(p.repoPath) + sep)))
        .toSorted((a, b) => b.repoPath.length - a.repoPath.length)
      return matches.length
        ? text(matches)
        : text(
            projects,
            `Không dự án nào có repoPath chứa ${target}. Đây là tất cả dự án; hỏi chủ dự án nên dùng dự án nào.`,
          )
    },
  )

  tool(
    'create_project',
    {
      title: 'Tạo dự án',
      description: 'Tạo dự án mới. Chỉ dùng khi chủ dự án yêu cầu hoặc đồng ý.',
      inputSchema: {
        id: z.string().describe('Mã 1–8 ký tự, bắt đầu bằng chữ cái, dùng làm tiền tố của mã task'),
        name: z.string(),
        description: z.string().optional(),
        repoPath: z.string().optional().describe('Đường dẫn tuyệt đối tới repo của dự án'),
        color: z.enum(projectColors).optional(),
      },
    },
    async (input) => text(await call<Project>('/projects', 'POST', input)),
  )

  tool(
    'list_tasks',
    {
      title: 'Liệt kê công việc',
      description:
        'Danh sách rút gọn (không có mô tả), mới nhất trước. Dùng get_task để đọc chi tiết. updatedSince giúp chỉ lấy task đổi sau một thời điểm.',
      inputSchema: {
        projectId: projectId.optional(),
        status: z.enum(statuses).optional(),
        assignee: z.enum(assignees).optional(),
        updatedSince: z.string().optional().describe('Thời điểm ISO 8601, ví dụ 2026-12-10T08:00:00.000Z'),
      },
      readOnly: true,
    },
    async (filters) => {
      const query = new URLSearchParams(Object.entries(filters).filter((e): e is [string, string] => !!e[1]))
      const tasks = await call<Task[]>('/tasks' + (query.size ? '?' + query : ''))
      return text(tasks.map(brief))
    },
  )

  tool(
    'get_task',
    {
      title: 'Đọc công việc',
      description: 'Đọc đầy đủ một task kèm lịch sử: thay đổi, bình luận và góp ý của chủ dự án.',
      inputSchema: { id: taskId },
      readOnly: true,
    },
    async ({ id }) => text(await withHistory(id)),
  )

  tool(
    'next_task',
    {
      title: 'Việc tiếp theo',
      description:
        'Gợi ý task todo nên làm tiếp: giao cho agent hoặc chưa giao, ưu tiên cao trước rồi cũ trước. Chỉ đọc, chưa nhận việc.',
      inputSchema: { projectId: projectId.optional() },
      readOnly: true,
    },
    async ({ projectId }) => {
      const query = new URLSearchParams({ status: 'todo', ...(projectId ? { projectId } : {}) })
      const candidates = (await call<Task[]>('/tasks?' + query))
        .filter((t) => t.assignee !== 'me')
        .toSorted(
          (a, b) => priorityRank[a.priority] - priorityRank[b.priority] || a.createdAt.localeCompare(b.createdAt),
        )
      if (!candidates[0])
        return text('Không còn task todo nào cho Agent' + (projectId ? ' trong ' + projectId : '') + '.')
      const rest = candidates.slice(1, 6).map(brief)
      return text({ next: await withHistory(candidates[0].id), alsoWaiting: rest })
    },
  )

  tool(
    'create_task',
    {
      title: 'Tạo công việc',
      description:
        'Tạo task trong một dự án. Mô tả nên nêu yêu cầu và cách kiểm tra. Agent không thể tạo task ở trạng thái done.',
      inputSchema: {
        projectId,
        title: z.string(),
        description: z.string().optional(),
        priority: z.enum(priorities).optional(),
        assignee: z.enum(assignees).optional().describe('Mặc định unassigned; dùng agent nếu bạn sẽ tự làm'),
        status: z.enum(agentStatuses).optional(),
      },
    },
    async ({ projectId, ...input }) => text(await call<Task>('/projects/' + projectId + '/tasks', 'POST', input)),
  )

  tool(
    'claim_task',
    {
      title: 'Nhận việc',
      description:
        'Nhận task: giao cho agent và chuyển sang in_progress. Trả về task kèm lịch sử để đọc góp ý trước khi làm.',
      inputSchema: {
        id: taskId,
        comment: z.string().max(taskLimits.comment).optional().describe('Kế hoạch ngắn hoặc lời nhắn cho chủ dự án'),
      },
    },
    async ({ id, comment }) => {
      const current = await call<Task>('/tasks/' + id)
      if (current.status === 'done') throw new VibeBoardError(`${id} đã hoàn tất. Hỏi chủ dự án trước khi mở lại.`, 409)
      await change(id, { status: 'in_progress', assignee: 'agent', comment }, current.version)
      return text(await withHistory(id))
    },
  )

  tool(
    'update_task',
    {
      title: 'Cập nhật công việc',
      description:
        'Sửa các trường của task. Truyền expectedVersion nếu bạn sửa dựa trên nội dung đã đọc trước đó; bỏ trống thì dùng phiên bản hiện tại. Không thể chuyển sang done.',
      inputSchema: {
        id: taskId,
        expectedVersion: z.number().int().positive().optional(),
        title: z.string().optional(),
        description: z.string().optional(),
        result: z.string().optional(),
        status: z.enum(agentStatuses).optional(),
        priority: z.enum(priorities).optional(),
        assignee: z.enum(assignees).optional(),
        comment: z.string().max(taskLimits.comment).optional().describe('Lời nhắn lưu vào lịch sử cùng thay đổi'),
      },
    },
    async ({ id, expectedVersion, ...changes }) => text(brief(await change(id, changes, expectedVersion))),
  )

  tool(
    'hand_off',
    {
      title: 'Bàn giao để duyệt',
      description: 'Làm xong: ghi kết quả và chuyển task sang review để chủ dự án kiểm tra.',
      inputSchema: {
        id: taskId,
        result: z
          .string()
          .min(1)
          .max(taskLimits.result)
          .describe('Đã làm gì, cách kiểm tra: lệnh, đường dẫn, commit hoặc PR'),
        comment: z.string().max(taskLimits.comment).optional().describe('Điều cần chủ dự án chú ý khi duyệt'),
      },
    },
    async ({ id, result, comment }) => {
      const task = await change(id, { status: 'review', result, comment })
      return text(brief(task), `${id} đã chuyển sang review. Chủ dự án sẽ duyệt hoặc trả lại kèm góp ý.`)
    },
  )

  tool(
    'add_comment',
    {
      title: 'Bình luận',
      description: 'Gửi câu hỏi hoặc ghi chú vào lịch sử task mà không đổi task.',
      inputSchema: { id: taskId, body: z.string().min(1).max(taskLimits.comment) },
    },
    async ({ id, body }) => text(await call<TaskEvent>('/tasks/' + id + '/comments', 'POST', { body })),
  )

  server.registerPrompt(
    'work_next',
    {
      title: 'Làm việc tiếp theo trên VibeBoard',
      description: 'Nhận task tiếp theo, làm và bàn giao để duyệt.',
      argsSchema: { projectId: z.string().optional().describe('Mã dự án; bỏ trống để tìm theo thư mục hiện tại') },
    },
    ({ projectId }) => ({
      messages: [
        {
          role: 'user',
          content: {
            type: 'text',
            text:
              (projectId
                ? `Dùng VibeBoard, dự án ${projectId}.`
                : 'Dùng VibeBoard. Tìm dự án bằng list_projects với path là thư mục đang làm việc.') +
              ' Gọi next_task, đọc mô tả và lịch sử, rồi claim_task. Làm việc trong repo của dự án, chạy kiểm tra mà dự án yêu cầu, rồi hand_off với result nêu rõ đã làm gì và cách kiểm tra. Nếu thiếu thông tin, add_comment để hỏi và dừng lại chờ trả lời.',
          },
        },
      ],
    }),
  )

  return server
}
