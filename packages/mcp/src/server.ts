import { resolve, sep } from 'node:path'
import { setTimeout } from 'node:timers/promises'
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import type { RequestHandlerExtra } from '@modelcontextprotocol/sdk/shared/protocol.js'
import type { CallToolResult, ServerNotification, ServerRequest } from '@modelcontextprotocol/sdk/types.js'
import { z } from 'zod'
import {
  assignees,
  labelLimits,
  milestoneLimits,
  contextNoteLimits,
  documentLimits,
  nameKey,
  priorities,
  projectColors,
  questionLimits,
  statuses,
  stepLimits,
  taskLimits,
  type FollowUp,
  type ContextNote,
  type DocumentDetail,
  type DocumentInfo,
  type Label,
  type Milestone,
  type Priority,
  type Project,
  type Task,
  type TaskEvent,
} from '@vibeboard/contracts'
import packageJson from '../package.json' with { type: 'json' }
import { createClient, feedbackText, VibeBoardError, type ClientOptions } from './client.ts'

export type Options = ClientOptions

const instructions = `VibeBoard là bảng công việc chung giữa chủ dự án và Agent. Quy trình:
1. Tìm dự án: list_projects với path là thư mục đang làm việc. Kết quả có mốc đang làm (activeMilestone), các mốc đang mở và các nhãn của dự án. Nếu chưa có dự án nào khớp, hỏi chủ dự án trước khi tạo.
2. Lấy việc: next_task (ưu tiên việc bị trả lại hoặc có góp ý mới, rồi việc thuộc mốc đang làm, rồi ưu tiên cao, rồi hạn chót sớm), hoặc get_task khi được giao một mã cụ thể như WEB-3. get_task và claim_task kèm cả ảnh trong task. Đọc cả events: khi task bị trả lại, góp ý của chủ dự án nằm trong body của các mục cuối.
3. claim_task trước khi bắt tay vào làm; task mà phiên Agent khác đang làm thì không nhận được, hãy chọn việc khác. Kết quả kèm bối cảnh dự án do chủ dự án viết; làm theo nó. Nếu được yêu cầu một việc chưa có trên bảng, create_task rồi claim_task. Mốc và nhãn ghi bằng tên và phải có sẵn trong dự án (xem list_milestones, list_labels); Agent không tạo mốc hay nhãn mới. Việc có từ 3 bước trở lên thì update_steps ngay sau khi nhận, rồi cập nhật lại mỗi khi xong một bước; task đã có sẵn steps thì làm tiếp từ bước chưa xong.
4. Trong lúc làm, add_comment để ghi lại quyết định quan trọng. Khi cần chủ dự án trả lời mới làm tiếp được, add_comment với question: true (kèm options nếu có sẵn vài phương án), rồi gọi ngay wait_for_answer để chờ và làm tiếp khi có câu trả lời; đừng kết thúc lượt.
5. Làm xong thì hand_off với result (đã làm gì: thay đổi, lệnh, commit, PR) và verify (các bước chủ dự án làm để tự thấy kết quả). Task chuyển sang review. Nếu chủ dự án vừa góp ý mà bạn chưa đọc, hand_off bị từ chối: gọi get_task, xử lý rồi bàn giao lại. Việc sửa giao diện thì kèm ảnh chụp kết quả qua images. Chỉ tạo tài liệu khi chủ dự án yêu cầu, trong chat hay trong task (ví dụ nhờ viết báo cáo, kế hoạch, bài viết): đưa toàn bộ vào Tài liệu bằng document của hand_off hay save_document, result chỉ ghi một hai câu, đừng ghi vào mô tả task. Không ai yêu cầu thì không tạo, dù kết quả dài. Viết result và verify bằng Markdown: tiêu đề ngắn, danh sách, bảng khi so sánh, khối code cho lệnh; bảng hiển thị có định dạng và chủ dự án sao chép đi nơi khác được.
Khi chủ dự án nói ra yêu cầu, sở thích hay quyết định mà phiên sau cũng cần biết và repo không ghi, suggest_context một câu ngắn. Làm việc không qua task thì đọc project_context trước.
Mặc định để chủ dự án duyệt sang done. Chỉ tự chuyển sang done (update_task với status done, kèm result) khi chủ dự án bảo bạn tự hoàn tất task đó. Khi một thao tác báo xung đột phiên bản, đọc lại task bằng get_task rồi quyết định có gửi lại hay không.`

const priorityRank: Record<Priority, number> = { high: 0, normal: 1, low: 2 }
const taskId = z.string().trim().min(1).describe('Mã công việc, ví dụ WEB-3')
const projectId = z.string().trim().min(1).describe('Mã dự án, ví dụ WEB')
const followUpReason: Record<FollowUp['reason'], string> = {
  returned: 'Chủ dự án đã trả lại, cần làm tiếp',
  feedback: 'Chủ dự án có góp ý mới; đọc rồi quyết định có cần làm tiếp không',
}
/** A task can be finished by an Agent but not created finished. */
const newStatuses = statuses.filter((s) => s !== 'done') as ['todo', 'in_progress', 'review']

function brief(task: Task) {
  const {
    id,
    projectId,
    title,
    status,
    priority,
    assignee,
    milestone,
    labels,
    dueDate,
    version,
    updatedAt,
    updatedBy,
  } = task
  return { id, projectId, title, status, priority, assignee, milestone, labels, dueDate, version, updatedAt, updatedBy }
}

const documentTitle = z
  .string()
  .min(1)
  .max(documentLimits.title)
  .describe('Tên tài liệu, ngắn và nói rõ nội dung. Trùng tên tài liệu đã có thì thay nội dung của nó')
const documentBody = z.string().min(1).max(documentLimits.body).describe('Nội dung đầy đủ, viết Markdown')
const imagePaths = z
  .array(z.string().min(1))
  .max(8)
  .optional()
  .describe(
    'Đường dẫn tuyệt đối của ảnh trên máy (PNG, JPEG, WebP, GIF) để đính kèm, ví dụ ảnh chụp giao diện sau khi sửa',
  )

const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Ngày dạng YYYY-MM-DD')
/** Fields for create_task and update_task beyond the basics; names must already exist in the project. */
const planningFields = {
  milestone: z
    .string()
    .max(milestoneLimits.name)
    .nullable()
    .optional()
    .describe('Tên mốc có sẵn trong dự án (xem list_milestones); null để bỏ mốc'),
  labels: z
    .array(z.string().max(labelLimits.name))
    .optional()
    .describe('Tên các nhãn có sẵn trong dự án (xem list_labels); thay toàn bộ nhãn hiện có, [] để gỡ hết'),
  dueDate: day.nullable().optional().describe('Hạn chót YYYY-MM-DD; null để bỏ hạn'),
  verify: z.string().max(taskLimits.verify).optional().describe('Các bước chủ dự án làm để tự kiểm tra kết quả'),
}

/** What the owner still wants changed in a document, for an Agent to work through. */
function openNotes({ notes = [] }: DocumentDetail) {
  const open = notes.filter((note) => !note.resolved)
  if (!open.length) return ''
  return (
    `Góp ý của chủ dự án chưa xử lý (${open.length}):\n` +
    open
      .map(({ id, quote, body }) => `- Góp ý ${id}, ${quote ? `về đoạn "${quote}"` : 'về cả tài liệu'}: ${body}`)
      .join('\n')
  )
}

function contextText({ id, name, context }: Project) {
  return `Bối cảnh dự án ${id} (${name}), do chủ dự án viết. Làm theo trừ khi task nói khác:\n\n${context.trim()}`
}

function text(value: unknown, note?: string): CallToolResult {
  const body = typeof value === 'string' ? value : JSON.stringify(value, null, 2)
  return { content: [{ type: 'text', text: note ? note + '\n\n' + body : body }] }
}

/** How long one wait_for_answer call lasts: Claude Code lets a tool run long, others may cut it off after a minute. */
const waitSeconds = { patient: 25 * 60, other: 50 }
const waitPollMs = 1000

type Extra = RequestHandlerExtra<ServerRequest, ServerNotification>

export function createServer({ baseUrl, actor, sessionId }: Options) {
  const { call, withHistory, change, unread, images, upload } = createClient({ baseUrl, actor, sessionId })

  const server = new McpServer({ name: 'vibeboard', version: packageJson.version }, { instructions })

  /** A task and its history, followed by the images they show. */
  async function withImages(detail: Awaited<ReturnType<typeof withHistory>>): Promise<CallToolResult> {
    const [{ shown, left }, documents] = await Promise.all([
      images(detail),
      // A board still running an older version has none.
      call<DocumentInfo[]>(`/projects/${detail.task.projectId}/documents`).catch(() => []),
    ])
    const result = text(detail)
    const own = documents.filter((document) => document.taskId === detail.task.id)
    if (own.length)
      result.content.push({
        type: 'text',
        text:
          'Tài liệu của task (đọc bằng read_document, sửa bằng save_document với cùng tên):\n' +
          own
            .map(
              (document) =>
                `- ${document.id}: ${document.title}` +
                (document.openNotes ? ` (${document.openNotes} góp ý chờ sửa)` : ''),
            )
            .join('\n'),
      })
    for (const image of shown)
      result.content.push(
        { type: 'text', text: 'Ảnh /api/attachments/' + image.id + ':' },
        { type: 'image', data: image.data, mimeType: image.type },
      )
    if (left)
      result.content.push({
        type: 'text',
        text: `Còn ${left} ảnh quá lớn, quá cũ hoặc không tải được nên không kèm ở đây.`,
      })
    return result
  }

  /** Refuses to put a task up for review, or finish it, while the owner has said something this session has not read. */
  async function requireRead(id: string, status: 'review' | 'done' = 'review') {
    const feedback = await unread(id)
    if (feedback.length)
      throw new VibeBoardError(
        `${id} có góp ý của chủ dự án mà bạn chưa đọc, nên chưa chuyển sang ${status}:\n\n${feedbackText(feedback)}\n\n` +
          `Gọi get_task để đọc lại task, xử lý góp ý rồi bàn giao lại.`,
        409,
      )
  }

  /** Tells the Agent early about unread feedback. The write already succeeded, so failing to look is not an error. */
  async function feedbackNote(id: string) {
    const feedback = await unread(id).catch(() => [])
    return feedback.length
      ? `Chủ dự án có góp ý mới trên ${id} mà bạn chưa đọc (gọi get_task để đọc lại task):\n${feedbackText(feedback)}`
      : undefined
  }

  function tool<Shape extends z.ZodRawShape>(
    name: string,
    config: { title: string; description: string; inputSchema: Shape; readOnly?: boolean },
    run: (args: z.infer<z.ZodObject<Shape>>, extra: Extra) => Promise<CallToolResult>,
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
      (async (args: z.infer<z.ZodObject<Shape>>, extra: Extra) => {
        try {
          return await run(args, extra)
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
        'Danh sách dự án với mã, tên, mô tả, repoPath, mốc đang làm (activeMilestone), các mốc đang mở và tên các nhãn. Truyền path (thư mục đang làm việc) để chỉ lấy dự án có repoPath chứa thư mục đó.',
      inputSchema: { path: z.string().optional().describe('Đường dẫn tuyệt đối của thư mục đang làm việc') },
      readOnly: true,
    },
    async ({ path }) => {
      const projects = await Promise.all(
        // The context can be long; project_context and claim_task give it where it is needed.
        (await call<Project[]>('/projects')).map(async ({ context: _context, ...project }) => {
          const [milestones, labels] = await Promise.all([
            call<Milestone[]>(`/projects/${project.id}/milestones`),
            call<Label[]>(`/projects/${project.id}/labels`),
          ])
          return {
            ...project,
            openMilestones: milestones.filter((m) => !m.closed).map(({ name, dueDate }) => ({ name, dueDate })),
            labels: labels.map((l) => l.name),
          }
        }),
      )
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
    'project_context',
    {
      title: 'Bối cảnh dự án',
      description:
        'Đọc bối cảnh của dự án do chủ dự án viết: mục tiêu, yêu cầu, điều đã chốt. claim_task đã kèm sẵn; dùng tool này khi làm việc mà không nhận task.',
      inputSchema: { projectId },
      readOnly: true,
    },
    async ({ projectId }) => {
      const project = await call<Project>('/projects/' + projectId)
      return text(project.context?.trim() ? contextText(project) : `Dự án ${project.id} chưa có bối cảnh.`)
    },
  )

  tool(
    'suggest_context',
    {
      title: 'Đề xuất bối cảnh',
      description:
        'Đề xuất điều mọi phiên sau nên biết về dự án; chủ dự án duyệt mới được lưu vào bối cảnh. Chỉ đề xuất mục tiêu, yêu cầu, sở thích, quyết định chủ dự án đã nói mà repo không ghi. Đừng đề xuất điều đọc code là biết, hay điều chỉ đúng với một task. Mỗi lần một ý, một câu ngắn; chỉ viết bản nháp dài khi chủ dự án bảo.',
      inputSchema: {
        projectId,
        body: z.string().min(1).max(contextNoteLimits.body).describe('Điều cần nhớ, viết tự đủ nghĩa; Markdown được'),
      },
    },
    async ({ projectId, body }) =>
      text(
        await call<ContextNote>(`/projects/${projectId}/context-notes`, 'POST', { body }),
        'Đã gửi đề xuất. Chủ dự án duyệt thì các phiên sau mới thấy.',
      ),
  )

  tool(
    'list_documents',
    {
      title: 'Liệt kê tài liệu',
      description:
        'Các tài liệu của một dự án (không có nội dung), mới sửa trước; openNotes là số góp ý chờ sửa. Đọc nội dung và góp ý bằng read_document.',
      inputSchema: { projectId },
      readOnly: true,
    },
    async ({ projectId }) =>
      text(
        (await call<DocumentInfo[]>(`/projects/${projectId}/documents`)).map(
          ({ id, title, taskId, actor, updatedAt, openNotes }) => ({
            id,
            title,
            taskId,
            actor,
            updatedAt,
            openNotes,
          }),
        ),
      ),
  )

  tool(
    'read_document',
    {
      title: 'Đọc tài liệu',
      description:
        'Đọc toàn bộ một tài liệu, kèm góp ý của chủ dự án, theo id lấy từ list_documents hoặc get_task. Khi được bảo sửa theo góp ý: đọc, sửa hết, rồi save_document với resolves là mã các góp ý đã sửa.',
      inputSchema: { id: z.number().int().positive() },
      readOnly: true,
    },
    async ({ id }) => {
      const document = await call<DocumentDetail>('/documents/' + id)
      const { title, projectId, taskId, body } = document
      const result = text(`${title} (tài liệu ${id}, ${taskId ?? projectId})\n\n${body}`)
      const notes = openNotes(document)
      if (notes) result.content.push({ type: 'text', text: notes })
      return result
    },
  )

  tool(
    'save_document',
    {
      title: 'Lưu tài liệu',
      description:
        'Lưu báo cáo, kế hoạch, nghiên cứu hay bài viết vào mục Tài liệu của dự án. Chỉ dùng khi chủ dự án yêu cầu tài liệu; không tự tạo. Sửa tài liệu cũ thì giữ nguyên title, gửi lại toàn bộ nội dung; bảng giữ bản trước. Đang bàn giao thì dùng document của hand_off.',
      inputSchema: {
        projectId,
        title: documentTitle,
        body: documentBody,
        taskId: taskId.optional().describe('Task mà tài liệu thuộc về, nếu có'),
        id: z.number().int().positive().optional().describe('Chỉ cần khi đổi tên một tài liệu đã có'),
        images: imagePaths,
        resolves: z
          .array(z.number().int().positive())
          .optional()
          .describe('Mã các góp ý của chủ dự án mà lần lưu này đã sửa xong, lấy từ read_document'),
      },
    },
    async ({ projectId, images: paths, ...document }) => {
      if (paths?.length) document.body += '\n\n' + (await upload(paths))
      const saved = await call<DocumentDetail>(`/projects/${projectId}/documents`, 'PUT', document)
      return text(
        [
          `Đã lưu tài liệu ${saved.id}: ${saved.title}.` + (saved.versions?.length ? ' Bảng giữ lại bản trước.' : ''),
          openNotes(saved),
        ]
          .filter(Boolean)
          .join('\n\n'),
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
        milestone: z.string().optional().describe('Tên mốc, hoặc "none" cho task chưa có mốc'),
        label: z.array(z.string()).optional().describe('Tên nhãn; lấy task có ít nhất một nhãn trong danh sách'),
        dueBefore: day.optional().describe('Lấy task có hạn chót từ ngày này trở về trước, YYYY-MM-DD'),
        q: z.string().optional().describe('Từ khoá tìm trong mã, tiêu đề, mô tả, tên mốc và nhãn; không phân biệt dấu'),
      },
      readOnly: true,
    },
    async ({ label, ...filters }) => {
      const query = new URLSearchParams(Object.entries(filters).filter((e): e is [string, string] => !!e[1]))
      for (const name of label ?? []) query.append('label', name)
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
    async ({ id }) => withImages(await withHistory(id)),
  )

  tool(
    'list_milestones',
    {
      title: 'Liệt kê mốc',
      description:
        'Các mốc của một dự án theo thứ tự, kèm ngày và trạng thái đóng; active cho biết mốc đang làm. Chỉ chủ dự án tạo và sửa mốc.',
      inputSchema: { projectId },
      readOnly: true,
    },
    async ({ projectId }) => {
      const [project, milestones] = await Promise.all([
        call<Project>('/projects/' + projectId),
        call<Milestone[]>(`/projects/${projectId}/milestones`),
      ])
      return text(
        milestones.map(({ name, position, dueDate, closed }) => ({
          name,
          position,
          dueDate,
          closed,
          active: name === project.activeMilestone,
        })),
      )
    },
  )

  tool(
    'list_labels',
    {
      title: 'Liệt kê nhãn',
      description: 'Các nhãn của một dự án với tên và màu. Chỉ chủ dự án tạo và sửa nhãn.',
      inputSchema: { projectId },
      readOnly: true,
    },
    async ({ projectId }) =>
      text((await call<Label[]>(`/projects/${projectId}/labels`)).map(({ name, color }) => ({ name, color }))),
  )

  tool(
    'next_task',
    {
      title: 'Việc tiếp theo',
      description:
        'Gợi ý task nên làm tiếp, giao cho agent hoặc chưa giao. Trước hết là việc chủ dự án trả lại, rồi việc đang làm hoặc chờ duyệt có góp ý mới (reason nêu lý do, đọc góp ý trong events). Sau đó là task todo: việc thuộc mốc đang làm của dự án, rồi ưu tiên cao, rồi hạn chót sớm (việc không có hạn xếp sau), rồi cũ trước. Chỉ đọc, chưa nhận việc.',
      inputSchema: { projectId: projectId.optional() },
      readOnly: true,
    },
    async ({ projectId }) => {
      const query = new URLSearchParams({ status: 'todo', ...(projectId ? { projectId } : {}) })
      const [tasks, projects, everything, followUps] = await Promise.all([
        call<Task[]>('/tasks?' + query),
        call<Project[]>('/projects'),
        call<Task[]>('/tasks' + (projectId ? '?' + new URLSearchParams({ projectId }) : '')),
        call<FollowUp[]>('/follow-ups').catch((error) => {
          // A board still running an older version has no follow-ups to offer.
          if (error instanceof VibeBoardError && error.status === 404) return []
          throw error
        }),
      ])
      const byId = new Map(everything.map((t) => [t.id, t]))
      const reasons = new Map(followUps.map((f) => [f.taskId, f.reason]))
      const reasonRank = (t: Task) => {
        const reason = reasons.get(t.id)
        return reason === 'returned' ? 0 : reason === 'feedback' ? 1 : 2
      }
      const explained = (t: Task) => {
        const reason = reasons.get(t.id)
        return reason ? { reason: followUpReason[reason] } : {}
      }
      const active = new Map(projects.map((p) => [p.id, p.activeMilestone && nameKey(p.activeMilestone)]))
      const inActive = (t: Task) => (t.milestone !== null && nameKey(t.milestone) === active.get(t.projectId) ? 0 : 1)
      const candidates = [...followUps.flatMap((f) => byId.get(f.taskId) ?? []), ...tasks]
        .filter((t) => t.assignee !== 'me')
        .toSorted(
          (a, b) =>
            reasonRank(a) - reasonRank(b) ||
            inActive(a) - inActive(b) ||
            priorityRank[a.priority] - priorityRank[b.priority] ||
            (a.dueDate ?? '9999').localeCompare(b.dueDate ?? '9999') ||
            a.createdAt.localeCompare(b.createdAt),
        )
      if (!candidates[0]) return text('Không còn việc nào cho Agent' + (projectId ? ' trong ' + projectId : '') + '.')
      const rest = candidates.slice(1, 6).map((t) => ({ ...brief(t), ...explained(t) }))
      const waiting = projectId
        ? (await call<DocumentInfo[]>(`/projects/${projectId}/documents`).catch(() => [])).filter((d) => d.openNotes)
        : []
      const note = waiting.length
        ? 'Tài liệu có góp ý chờ sửa (đọc bằng read_document): ' +
          waiting.map(({ id, title, openNotes: count }) => `${id} "${title}" (${count})`).join(', ')
        : undefined
      return text({
        ...explained(candidates[0]),
        ...(note ? { note } : {}),
        next: await withHistory(candidates[0].id),
        alsoWaiting: rest,
      })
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
        status: z.enum(newStatuses).optional(),
        ...planningFields,
      },
    },
    async ({ projectId, ...input }) => text(await call<Task>('/projects/' + projectId + '/tasks', 'POST', input)),
  )

  tool(
    'claim_task',
    {
      title: 'Nhận việc',
      description:
        'Nhận task: giao cho agent và chuyển sang in_progress. Trả về task kèm lịch sử để đọc góp ý trước khi làm. Bị từ chối khi một phiên Agent khác còn kết nối đang làm task đó.',
      inputSchema: {
        id: taskId,
        comment: z.string().max(taskLimits.comment).optional().describe('Kế hoạch ngắn hoặc lời nhắn cho chủ dự án'),
      },
    },
    async ({ id, comment }) => {
      const current = await call<Task>('/tasks/' + id)
      if (current.status === 'done') throw new VibeBoardError(`${id} đã hoàn tất. Hỏi chủ dự án trước khi mở lại.`, 409)
      await change(id, { status: 'in_progress', assignee: 'agent', comment }, current.version)
      const [result, project] = await Promise.all([
        withHistory(id).then(withImages),
        call<Project>('/projects/' + current.projectId),
      ])
      if (project.context?.trim()) result.content.push({ type: 'text', text: contextText(project) })
      return result
    },
  )

  tool(
    'update_task',
    {
      title: 'Cập nhật công việc',
      description:
        'Sửa các trường của task. Truyền expectedVersion nếu bạn sửa dựa trên nội dung đã đọc trước đó; bỏ trống thì dùng phiên bản hiện tại. Chỉ chuyển sang done khi chủ dự án bảo bạn tự hoàn tất; còn lại dùng hand_off để chủ dự án duyệt. Chuyển sang review hoặc done bị từ chối khi chủ dự án có góp ý mà bạn chưa đọc.',
      inputSchema: {
        id: taskId,
        expectedVersion: z.number().int().positive().optional(),
        title: z.string().optional(),
        description: z.string().optional(),
        result: z.string().optional(),
        status: z.enum(statuses).optional(),
        priority: z.enum(priorities).optional(),
        assignee: z.enum(assignees).optional(),
        ...planningFields,
        comment: z.string().max(taskLimits.comment).optional().describe('Lời nhắn lưu vào lịch sử cùng thay đổi'),
      },
    },
    async ({ id, expectedVersion, ...changes }) => {
      if (changes.status === 'review' || changes.status === 'done') await requireRead(id, changes.status)
      const task = await change(id, changes, expectedVersion)
      return text(brief(task), await feedbackNote(id))
    },
  )

  tool(
    'update_steps',
    {
      title: 'Cập nhật các bước',
      description:
        'Chia task thành các bước và đánh dấu bước đã xong, để chủ dự án thấy tiến độ (ví dụ 3/5) trên thẻ. Gửi cả danh sách theo thứ tự làm; danh sách này thay danh sách cũ. Gọi lại ngay khi xong mỗi bước. Không tăng phiên bản, không ghi lịch sử.',
      inputSchema: {
        id: taskId,
        steps: z
          .array(
            z.object({
              title: z.string().min(1).max(stepLimits.title).describe('Việc của bước, ngắn gọn, bắt đầu bằng động từ'),
              done: z.boolean().optional().describe('true khi đã xong'),
            }),
          )
          .max(stepLimits.perTask),
      },
    },
    async ({ id, steps }) => {
      const task = await call<Task>(`/tasks/${id}/steps`, 'PUT', { steps })
      const done = task.steps.filter((step) => step.done).length
      const next = task.steps.find((step) => !step.done)
      const progress = `${id}: xong ${done}/${task.steps.length} bước.` + (next ? ` Bước tiếp: ${next.title}` : '')
      return text([progress, await feedbackNote(id)].filter(Boolean).join('\n\n'))
    },
  )

  tool(
    'hand_off',
    {
      title: 'Bàn giao để duyệt',
      description:
        'Làm xong: ghi kết quả, các bước để chủ dự án tự kiểm tra, rồi chuyển task sang review để chủ dự án duyệt. Bị từ chối khi chủ dự án có góp ý mà bạn chưa đọc; khi đó gọi get_task, xử lý góp ý rồi bàn giao lại.',
      inputSchema: {
        id: taskId,
        result: z
          .string()
          .min(1)
          .max(taskLimits.result)
          .describe(
            'Đã làm gì: thay đổi chính, lệnh đã chạy, commit hoặc PR. Viết Markdown được. Có tài liệu thì chỉ cần một hai câu',
          ),
        verify: z
          .string()
          .max(taskLimits.verify)
          .optional()
          .describe('Các bước chủ dự án làm để tự thấy kết quả: mở ở đâu, bấm gì, thấy gì'),
        comment: z.string().max(taskLimits.comment).optional().describe('Điều cần chủ dự án chú ý khi duyệt'),
        images: imagePaths,
        document: z
          .object({ title: documentTitle, body: documentBody })
          .optional()
          .describe(
            'Chỉ khi chủ dự án yêu cầu tài liệu (báo cáo, kế hoạch, bài viết): lưu vào mục Tài liệu của dự án, gắn với task',
          ),
      },
    },
    async ({ id, result, verify, comment, images: paths, document }) => {
      // The version is read before the check, so an owner edit that lands in between is a conflict, not lost.
      const { version, projectId } = await call<Task>('/tasks/' + id)
      await requireRead(id)
      if (document) await call(`/projects/${projectId}/documents`, 'PUT', { ...document, taskId: id })
      if (paths?.length) result += '\n\n' + (await upload(paths))
      const task = await change(id, { status: 'review', result, verify, comment }, version)
      const left = task.steps?.filter((step) => !step.done).length
      return text(
        brief(task),
        `${id} đã chuyển sang review. Chủ dự án sẽ duyệt hoặc trả lại kèm góp ý.` +
          (left ? ` Còn ${left} bước chưa đánh dấu xong; gọi update_steps nếu thật ra đã làm.` : ''),
      )
    },
  )

  tool(
    'add_comment',
    {
      title: 'Bình luận',
      description:
        'Gửi câu hỏi hoặc ghi chú vào lịch sử task mà không đổi task. Khi cần chủ dự án trả lời mới làm tiếp được, truyền question: true; bảng báo cho chủ dự án trên header. Nếu đoán được các câu trả lời, kèm options để chủ dự án bấm chọn ngay.',
      inputSchema: {
        id: taskId,
        body: z.string().min(1).max(taskLimits.comment),
        images: imagePaths,
        question: z.boolean().optional().describe('true khi cần chủ dự án trả lời mới làm tiếp được'),
        options: z
          .array(z.string().min(1).max(questionLimits.option))
          .min(2)
          .max(questionLimits.options)
          .optional()
          .describe(
            'Các phương án trả lời để bấm chọn: ngắn, tự nó đủ nghĩa, phương án bạn khuyên dùng đứng đầu. Không cần đánh số hay thêm "Khác": chủ dự án luôn tự nhập được.',
          ),
      },
    },
    async ({ id, body, question: asks, options, images: paths }) => {
      const question = asks || options !== undefined
      if (paths?.length) body += '\n\n' + (await upload(paths))
      const event = await call<TaskEvent>('/tasks/' + id + '/comments', 'POST', {
        body,
        // Left out otherwise, so a board still running an older version takes an ordinary comment.
        ...(question ? { question } : {}),
        ...(options ? { options } : {}),
      })
      const asked =
        question &&
        'Câu hỏi đã hiện cho chủ dự án trên header và ở mục Chờ tôi duyệt. Gọi ngay wait_for_answer để chờ câu trả lời rồi làm tiếp.'
      return text(event, [asked, await feedbackNote(id)].filter(Boolean).join('\n\n') || undefined)
    },
  )

  tool(
    'wait_for_answer',
    {
      title: 'Chờ trả lời',
      description:
        'Chờ chủ dự án trả lời các câu hỏi đang mở của task trên bảng, rồi trả về câu trả lời kèm task và lịch sử. Gọi ngay sau khi hỏi bằng add_comment. Nếu hết giờ mà chưa có trả lời thì gọi lại để chờ tiếp.',
      inputSchema: {
        id: taskId,
        seconds: z
          .number()
          .int()
          .min(1)
          .max(3600)
          .optional()
          .describe('Chờ tối đa bao lâu; bỏ trống để dùng mức hợp với công cụ của bạn'),
      },
      readOnly: true,
    },
    async ({ id, seconds }, { signal, sendNotification, _meta }) => {
      const patient = server.server.getClientVersion()?.name === 'claude-code'
      const limit = seconds ?? (patient ? waitSeconds.patient : waitSeconds.other)
      const started = Date.now()
      const deadline = started + limit * 1000
      let told = started
      while (!signal.aborted) {
        // A board that restarts meanwhile is back in a moment.
        const state = await call<{ open: number }>(`/tasks/${id}/wait`, 'POST').catch((error) => {
          if (error instanceof VibeBoardError && error.status === 0 && Date.now() < deadline) return null
          throw error
        })
        if (state?.open === 0) {
          const answers = feedbackText(await unread(id))
          const result = await withImages(await withHistory(id))
          const note = answers
            ? `Chủ dự án đã viết trên ${id}:\n${answers}\n\nLàm tiếp theo đó.`
            : `${id} không còn câu hỏi nào đang chờ trả lời. Đọc lịch sử dưới đây rồi làm tiếp.`
          return { ...result, content: [{ type: 'text', text: note }, ...result.content] }
        }
        if (Date.now() >= deadline)
          return text(
            `Chủ dự án chưa trả lời trên ${id}. Gọi lại wait_for_answer để chờ tiếp` +
              (patient
                ? '.'
                : '; sau khoảng 10 lần mà vẫn chưa có thì dừng, báo chủ dự án trả lời xong hãy nhắn bạn làm tiếp.'),
          )
        // Progress keeps clients that watch for it from giving up on a call that only waits.
        if (_meta?.progressToken !== undefined && Date.now() - told > 20_000) {
          told = Date.now()
          await sendNotification({
            method: 'notifications/progress',
            params: {
              progressToken: _meta.progressToken,
              progress: Math.round((told - started) / 1000),
              message: 'Đang chờ chủ dự án trả lời ' + id,
            },
          })
        }
        await setTimeout(waitPollMs, undefined, { signal }).catch(() => undefined)
      }
      return text('Đã ngừng chờ.')
    },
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
              ' Gọi next_task, đọc mô tả và lịch sử, rồi claim_task. Làm việc trong repo của dự án, chạy kiểm tra mà dự án yêu cầu, rồi hand_off với result nêu rõ đã làm gì và verify ghi cách kiểm tra, cả hai viết bằng Markdown. Nếu thiếu thông tin, add_comment với question: true để hỏi, rồi wait_for_answer để chờ và làm tiếp.',
          },
        },
      ],
    }),
  )

  return server
}
