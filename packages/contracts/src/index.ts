import { z } from 'zod'

export const statuses = ['todo', 'in_progress', 'review', 'done'] as const
export const priorities = ['low', 'normal', 'high'] as const
export const assignees = ['unassigned', 'me', 'agent'] as const
export const defaultProjectColor = 'neutral'
export const projectColors = [defaultProjectColor, 'violet', 'blue', 'teal', 'orange', 'rose'] as const

export const projectLimits = { name: 80, id: 8, description: 500, repoPath: 1024, context: 6000 } as const
export const milestoneLimits = { name: 40 } as const
export const labelLimits = { name: 24, perTask: 20 } as const
export const taskLimits = { title: 160, description: 32000, result: 32000, verify: 8000, comment: 8000 } as const
export const eventKinds = ['created', 'updated', 'comment'] as const
/** Header naming who sends a request. Requests without it are recorded as `agent`. */
export const actorHeader = 'x-actor'
/** The Agent session making a request, so a task one session works on is not taken by another. */
export const sessionHeader = 'x-agent-session'
export const defaultActor = 'agent'
/** The board owner, who decides what is asked for and may do everything on the board. */
export const ownerActor = 'me'

export const actor = z
  .string()
  .trim()
  .min(1, 'Nhập tên người thao tác trong X-Actor.')
  .max(40, 'Tên trong X-Actor tối đa 40 ký tự.')
  .regex(
    /^[\p{L}\p{N}][\p{L}\p{N} ._-]*$/u,
    'Tên trong X-Actor chỉ dùng chữ, số, khoảng trắng, dấu chấm, gạch dưới hoặc gạch ngang.',
  )

const commentBody = z
  .string({ error: 'Nhập nội dung bình luận.' })
  .trim()
  .max(taskLimits.comment, 'Bình luận tối đa 8.000 ký tự.')
/** MCP servers report every this many seconds; a session missing 2.5 beats is treated as gone. */
export const agentHeartbeatSeconds = 30

export const agentSessionId = z.uuid({ error: 'sessionId cần là UUID.' })

export const agentHeartbeat = z.strictObject({
  sessionId: agentSessionId,
  client: z.string().trim().max(80, 'Tên công cụ tối đa 80 ký tự.').default(''),
  cwd: z.string().trim().max(projectLimits.repoPath, 'Đường dẫn thư mục tối đa 1.024 ký tự.').default(''),
})

export const activityQuery = z.strictObject({
  limit: z.coerce.number().int().min(1).max(100).default(20),
})

export const questionLimits = { options: 6, option: 120 } as const
const questionOptions = z
  .array(z.string().trim().min(1, 'Nhập nội dung phương án.').max(questionLimits.option, 'Phương án tối đa 120 ký tự.'))
  .max(questionLimits.options, 'Một câu hỏi có tối đa 6 phương án.')
export const createComment = z.strictObject({
  body: commentBody.min(1, 'Nhập nội dung bình luận.'),
  /** The Agent needs an answer from the owner to go on. */
  question: z.boolean().default(false),
  /** Answers to a question the owner can pick with one click. */
  options: questionOptions.default([]),
  /** Id of the question the owner answers; a comment without it answers all that are open on the task. */
  answerTo: z.number().int().positive().optional(),
})

export const stepLimits = { perTask: 20, title: 160 } as const
const taskSteps = z
  .array(
    z.strictObject({
      title: z
        .string({ error: 'Nhập tên bước.' })
        .trim()
        .min(1, 'Nhập tên bước.')
        .max(stepLimits.title, 'Tên bước tối đa 160 ký tự.'),
      done: z.boolean().default(false),
    }),
  )
  .max(stepLimits.perTask, 'Một công việc có tối đa 20 bước.')
/** All of a task's steps, in order; the list replaces the one before. */
export const updateSteps = z.strictObject({ steps: taskSteps })
export type TaskStep = z.output<typeof taskSteps>[number]

export const documentLimits = { title: 120, body: 200_000, versions: 20, quote: 2000, note: 2000 } as const
const documentTitle = z
  .string({ error: 'Nhập tên tài liệu.' })
  .trim()
  .min(1, 'Nhập tên tài liệu.')
  .max(documentLimits.title, 'Tên tài liệu tối đa 120 ký tự.')
const documentBody = z
  .string({ error: 'Nhập nội dung tài liệu.' })
  .max(documentLimits.body, 'Tài liệu tối đa 200.000 ký tự.')
/** Saves a document: over the one with `id`, else over the one with the same title, else as a new one. */
export const saveDocument = z.strictObject({
  id: z.number().int().positive().optional(),
  title: documentTitle,
  body: documentBody.refine((text) => text.trim() !== '', 'Nhập nội dung tài liệu.'),
  taskId: z.string().trim().min(1).optional(),
  /** Ids of the owner's notes this takes care of. */
  resolves: z.array(z.number().int().positive()).max(200).default([]),
})
export const restoreDocument = z.strictObject({ version: z.number().int().positive() })
export const createDocumentNote = z.strictObject({
  quote: z.string().trim().max(documentLimits.quote, 'Đoạn chọn tối đa 2.000 ký tự.').default(''),
  before: z.string().max(100).default(''),
  body: z.string().trim().min(1, 'Nhập góp ý.').max(documentLimits.note, 'Góp ý tối đa 2.000 ký tự.'),
})
export const updateDocumentNote = z.strictObject({ resolved: z.boolean() })

export const contextNoteLimits = { body: 4000, perProject: 20 } as const
export const createContextNote = z.strictObject({
  body: z.string().trim().min(1, 'Nhập nội dung đề xuất.').max(contextNoteLimits.body, 'Đề xuất tối đa 4.000 ký tự.'),
})

const notesHeading = '## Ghi nhớ'
/** A project's context with a suggestion added: a single line as a point under "Ghi nhớ", anything longer at the end. */
export function addToContext(context: string, note: string) {
  const text = context.trimEnd()
  if (note.includes('\n') || note.startsWith('#')) return text + (text && '\n\n') + note
  const point = '- ' + note.replace(/^[-*]\s+/, '')
  const lines = text.split('\n')
  const heading = lines.findIndex((line) => line.trim() === notesHeading)
  if (heading < 0) return text + (text && '\n\n') + notesHeading + '\n\n' + point
  let end = lines.findIndex((line, index) => index > heading && /^#{1,2} /.test(line))
  if (end < 0) end = lines.length
  while (!lines[end - 1]!.trim()) end--
  const before = lines.slice(0, end)
  if (end === heading + 1) before.push('')
  return [...before, point, ...lines.slice(end)].join('\n')
}

/** How many days a finished task may be kept before it is deleted on its own. */
export const retentionChoices = [30, 90, 180, 365] as const

/** Finished tasks left alone for `days` days, in one project or all. */
export const finishedQuery = z.strictObject({
  days: z.coerce.number().int().min(0).max(3650),
  projectId: z.string().trim().min(1).optional(),
})
export const updateStorage = z.strictObject({
  retentionDays: z.literal(retentionChoices, { error: 'Chọn 30, 90, 180 hoặc 365 ngày.' }).nullable(),
})

export const imageTypes = ['image/png', 'image/jpeg', 'image/webp', 'image/gif'] as const
export type ImageType = (typeof imageTypes)[number]
export const imageLimits = { bytes: 10 * 1024 * 1024, name: 120 } as const

/** Ids of the uploaded images a text shows, in order, each once. */
export function attachmentIds(...texts: string[]) {
  const found = texts.join('\n').matchAll(/\/api\/attachments\/([0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12})/g)
  return [...new Set(Array.from(found, (match) => match[1]!))]
}

/** Markdown that shows an uploaded image. Brackets in its name would end the alt text early. */
export function imageMarkdown(image: { id: string; name: string }) {
  return `![${image.name.replace(/[[\]\\\n]/g, ' ').trim() || 'Ảnh'}](/api/attachments/${image.id})`
}

const imagePattern = String.raw`!\[[^\]]*\]\(\/api\/attachments\/[0-9a-f-]{36}\)`
const imagesAtEnd = new RegExp(String.raw`\n{0,2}((?:${imagePattern}\s*)+)$`)

/** A text apart from the images at its end, which is where the board puts those someone attaches. */
export function splitImages(value: string) {
  const match = imagesAtEnd.exec(value)
  return match
    ? { text: value.slice(0, match.index), images: match[1]!.match(new RegExp(imagePattern, 'g'))! }
    : { text: value, images: [] }
}

/** The other way around: the images in a row under the text. */
export function joinImages(text: string, images: string[]) {
  return images.length ? text + (text && '\n\n') + images.join(' ') : text
}

/** Markdown for a place that shows plain text: images become "[ảnh]". */
export function withoutImages(text: string) {
  return text.replace(/!\[[^\]]*\]\([^)]*\)/g, '[ảnh]')
}

/** Drops Vietnamese diacritics so "Đăng nhập" can be matched or turned into an ASCII code. */
export function stripDiacritics(text: string) {
  return text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[đĐ]/g, (letter) => (letter === 'đ' ? 'd' : 'D'))
}

/** Lowercase, accent-free form used to compare a search term with task text: "dang nhap" finds "Đăng nhập". */
export function searchable(text: string) {
  return stripDiacritics(text).toLocaleLowerCase('vi')
}

/** Whether a task's id, title, description, milestone or labels contain the term, accents and case ignored. */
export function taskMatches(
  task: { id: string; title: string; description: string; milestone: string | null; labels: string[] },
  term: string,
) {
  const wanted = searchable(term.trim())
  if (!wanted) return true
  return searchable([task.id, task.title, task.description, task.milestone ?? '', ...task.labels].join(' ')).includes(
    wanted,
  )
}

/** Lowercase form of a milestone or label name: names are unique in a project whatever their case. */
export function nameKey(name: string) {
  return name.trim().toLocaleLowerCase('vi')
}

/** A calendar day, YYYY-MM-DD, that exists (2026-02-30 does not). */
export const isoDate = z
  .string({ error: 'Nhập ngày dạng YYYY-MM-DD.' })
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Nhập ngày dạng YYYY-MM-DD.')
  .refine((value) => {
    // An impossible month makes an invalid Date; an impossible day rolls over into the next month.
    const date = new Date(value + 'T00:00:00Z')
    return !Number.isNaN(date.getTime()) && date.toISOString().startsWith(value)
  }, 'Ngày này không tồn tại.')

const milestoneName = z
  .string({ error: 'Nhập tên mốc.' })
  .trim()
  .min(1, 'Nhập tên mốc.')
  .max(milestoneLimits.name, 'Tên mốc tối đa 40 ký tự.')
export const createMilestone = z.strictObject({
  name: milestoneName,
  dueDate: isoDate.nullable().default(null),
  closed: z.boolean().default(false),
})
export const updateMilestone = z
  .strictObject({
    name: milestoneName,
    /** New place in the project's list, from 0. */
    position: z.number().int().min(0),
    dueDate: isoDate.nullable(),
    closed: z.boolean(),
  })
  .partial()
  .refine((m) => Object.keys(m).length > 0, 'Cần ít nhất một thay đổi.')

const labelName = z
  .string({ error: 'Nhập tên nhãn.' })
  .trim()
  .min(1, 'Nhập tên nhãn.')
  .max(labelLimits.name, 'Tên nhãn tối đa 24 ký tự.')

const projectId = z
  .string({ error: 'Nhập mã dự án.' })
  .trim()
  .toUpperCase()
  .min(1, { error: 'Nhập mã dự án.', abort: true })
  .max(projectLimits.id, 'Mã dự án tối đa 8 ký tự.')
  .regex(/^[A-Z][A-Z0-9]*$/, 'Bắt đầu mã bằng chữ cái A–Z và chỉ dùng chữ cái hoặc chữ số.')
const projectFields = z.strictObject({
  name: z
    .string({ error: 'Nhập tên dự án.' })
    .trim()
    .min(1, 'Nhập tên dự án.')
    .max(projectLimits.name, 'Tên dự án tối đa 80 ký tự.'),
  description: z.string().trim().max(projectLimits.description, 'Mô tả dự án tối đa 500 ký tự.'),
  repoPath: z.string().trim().max(projectLimits.repoPath, 'Đường dẫn thư mục tối đa 1.024 ký tự.'),
  color: z.enum(projectColors, { error: 'Chọn một màu dự án trong danh sách.' }),
})

export const createProject = projectFields.extend({
  id: projectId,
  description: projectFields.shape.description.default(''),
  repoPath: projectFields.shape.repoPath.default(''),
  color: projectFields.shape.color.default(defaultProjectColor),
})
export const createLabel = z.strictObject({
  name: labelName,
  color: z.enum(projectColors, { error: 'Chọn một màu trong danh sách.' }).default(defaultProjectColor),
})
export const updateLabel = z
  .strictObject({
    name: labelName,
    color: z.enum(projectColors, { error: 'Chọn một màu trong danh sách.' }),
  })
  .partial()
  .refine((l) => Object.keys(l).length > 0, 'Cần ít nhất một thay đổi.')

export const updateProject = projectFields
  .partial()
  .extend({
    /** Name of the milestone the project is working towards now, or null for none. */
    activeMilestone: milestoneName.nullable().optional(),
    /** What every Agent should know about the project. Only the owner writes it. */
    context: z.string().max(projectLimits.context, 'Bối cảnh tối đa 6.000 ký tự.').optional(),
  })
  .refine((p) => Object.keys(p).length > 0, 'Cần ít nhất một thay đổi.')

const taskFields = z.strictObject({
  title: z
    .string({ error: 'Nhập tiêu đề công việc.' })
    .trim()
    .min(1, 'Nhập tiêu đề công việc.')
    .max(taskLimits.title, 'Tiêu đề tối đa 160 ký tự.'),
  description: z.string().max(taskLimits.description, 'Mô tả tối đa 32.000 ký tự.'),
  result: z.string().max(taskLimits.result, 'Kết quả tối đa 32.000 ký tự.'),
  /** Steps the owner follows to see the result for themselves: where to go, what to do, what to expect. */
  verify: z.string().max(taskLimits.verify, 'Cách kiểm tra tối đa 8.000 ký tự.'),
  status: z.enum(statuses, { error: 'Chọn trạng thái công việc.' }),
  priority: z.enum(priorities, { error: 'Chọn mức ưu tiên.' }),
  assignee: z.enum(assignees, { error: 'Chọn người phụ trách trong danh sách.' }),
  /** Name of one of the project's milestones, or null for none. */
  milestone: milestoneName.nullable(),
  /** Names of the project's labels on the task. */
  labels: z.array(labelName).max(labelLimits.perTask, 'Một công việc có tối đa 20 nhãn.'),
  /** The day the task is due, YYYY-MM-DD, or null. */
  dueDate: isoDate.nullable(),
})

export const createTask = taskFields.extend({
  description: taskFields.shape.description.default(''),
  result: taskFields.shape.result.default(''),
  verify: taskFields.shape.verify.default(''),
  status: taskFields.shape.status.default('todo'),
  priority: taskFields.shape.priority.default('normal'),
  assignee: taskFields.shape.assignee.default('unassigned'),
  milestone: taskFields.shape.milestone.default(null),
  labels: taskFields.shape.labels.default([]),
  dueDate: taskFields.shape.dueDate.default(null),
})
export const updateTask = taskFields
  .partial()
  .extend({
    expectedVersion: z.number().int().positive().optional(),
    comment: commentBody.optional(),
    /**
     * Where the task goes in its Kanban lane (the new one when status changes): right before this task, or at the
     * end with null. Only moving a task in its lane is no change to the task: no new version, nothing in its history.
     */
    placeBefore: z.string().trim().min(1).nullable().optional(),
  })
  .refine(
    (p) => Object.entries(p).some(([k, v]) => k !== 'expectedVersion' && (k !== 'comment' || v)),
    'Cần ít nhất một thay đổi.',
  )

export const taskQuery = z.strictObject({
  projectId: projectId.optional(),
  status: z.enum(statuses).optional(),
  assignee: z.enum(assignees).optional(),
  updatedSince: z.iso.datetime({ error: 'updatedSince cần dạng ISO 8601, ví dụ 2026-12-10T08:00:00.000Z.' }).optional(),
  /** A milestone name, or "none" for tasks without one. */
  milestone: z.string().trim().min(1).optional(),
  /** Label names, repeated (label=ui&label=bug): tasks with at least one of them. */
  label: z
    .union([z.string().trim().min(1), z.array(z.string().trim().min(1))])
    .transform((value) => (Array.isArray(value) ? value : [value]))
    .optional(),
  /** Tasks due on or before this day. */
  dueBefore: isoDate.optional(),
  /** Words to find in the id, title, description, milestone or labels, accents ignored. */
  q: z.string().max(200).optional(),
})

export type Status = (typeof statuses)[number]
export type Priority = (typeof priorities)[number]
/** Marks a file made by GET /projects/:id/export; `version` changes if the layout ever does. */
export const exportFormat = 'vibeboard-project'
const exportedChange = z.object({
  field: taskFields.keyof(),
  from: z.string().optional(),
  to: z.string().optional(),
})
const exportedEvent = z.object({
  actor,
  kind: z.enum(eventKinds),
  body: commentBody.default(''),
  question: z.boolean().default(false),
  options: questionOptions.default([]),
  createdAt: z.iso.datetime({ error: 'createdAt cần dạng ISO 8601.' }),
  changes: z.array(exportedChange).default([]),
})
/**
 * A project's milestones, labels and tasks with their history, as written by export and read by import. Unknown keys
 * (a task's old id, version…) are ignored, so a file from a later version still loads what this one understands.
 */
export const projectExport = z.object({
  format: z.literal(exportFormat, { error: 'Tệp không phải bản xuất dự án VibeBoard.' }),
  version: z.literal(1, { error: 'Phiên bản tệp này chưa được hỗ trợ.' }),
  exportedAt: z.string().optional(),
  project: z.object({
    id: z.string(),
    name: z.string(),
    description: z.string().default(''),
    repoPath: z.string().default(''),
    color: z.enum(projectColors).default(defaultProjectColor),
    activeMilestone: milestoneName.nullable().default(null),
    context: z.string().max(projectLimits.context).default(''),
  }),
  milestones: z
    .array(
      z.object({ name: milestoneName, dueDate: isoDate.nullable().default(null), closed: z.boolean().default(false) }),
    )
    .default([]),
  labels: z.array(z.object({ name: labelName, color: z.enum(projectColors).default(defaultProjectColor) })).default([]),
  tasks: z
    .array(
      z.object({
        ...createTask.shape,
        /** Only to tell which task a document was written for; the task gets a new one. */
        id: z.string().optional(),
        steps: taskSteps.default([]),
        createdAt: z.iso.datetime({ error: 'createdAt cần dạng ISO 8601.' }),
        updatedAt: z.iso.datetime({ error: 'updatedAt cần dạng ISO 8601.' }),
        updatedBy: z.string().max(40).default(''),
        events: z.array(exportedEvent).default([]),
      }),
    )
    .max(10_000, 'Một tệp nhập tối đa 10.000 công việc.'),
  documents: z
    .array(
      z.object({
        title: documentTitle,
        body: documentBody,
        taskId: z.string().nullable().default(null),
        actor,
        createdAt: z.iso.datetime(),
        updatedAt: z.iso.datetime(),
      }),
    )
    .default([]),
  /** Images the tasks and documents show, as base64. */
  attachments: z
    .array(z.object({ id: z.uuid(), name: z.string().max(imageLimits.name), data: z.base64() }))
    .default([]),
})
export type ProjectExport = z.input<typeof projectExport>
export type ProjectImport = z.output<typeof projectExport>
/** What POST /projects/:id/import brought in. */
export interface ImportSummary {
  tasks: number
  events: number
  /** Milestones and labels the project did not have yet. */
  createdMilestones: string[]
  createdLabels: string[]
}

export type Assignee = (typeof assignees)[number]
export type ProjectColor = (typeof projectColors)[number]
export type ProjectInput = z.output<typeof createProject>
export type ProjectPatch = z.output<typeof updateProject>
export type TaskInput = z.output<typeof createTask>
export type TaskPatch = z.output<typeof updateTask>
export type TaskQuery = z.output<typeof taskQuery>

export interface Project extends ProjectInput {
  isDemo: boolean
  createdAt: string
  /** Name of the milestone the project is working towards now. */
  activeMilestone: string | null
  /** What every Agent should know about the project, as Markdown. */
  context: string
}

/** A text an Agent wrote for the owner to read again, without the text itself. */
export interface DocumentInfo {
  id: number
  projectId: string
  /** The task it was written for. */
  taskId: string | null
  title: string
  /** Who changed it last. */
  actor: string
  createdAt: string
  updatedAt: string
  /** The owner has not opened it since it last changed. */
  unread: boolean
  /** Notes the owner left that no Agent has taken care of yet. */
  openNotes: number
}
export interface DocumentVersion {
  id: number
  actor: string
  createdAt: string
}
/** What the owner wants changed in a document. */
export interface DocumentNote {
  id: number
  /** The passage it is about, as shown on the page, or '' for the whole document. */
  quote: string
  before: string
  body: string
  createdAt: string
  resolved: boolean
}
export interface DocumentDetail extends DocumentInfo {
  body: string
  /** What it said before, the latest first. */
  versions: DocumentVersion[]
  /** Oldest first. */
  notes: DocumentNote[]
}

/** Something an Agent suggests adding to a project's context, until the owner takes or drops it. */
export interface ContextNote {
  id: number
  projectId: string
  actor: string
  body: string
  createdAt: string
}

export interface Milestone {
  id: number
  projectId: string
  name: string
  /** Place in the project's list, from 0. */
  position: number
  dueDate: string | null
  closed: boolean
  createdAt: string
}

export interface Label {
  id: number
  projectId: string
  name: string
  color: ProjectColor
  createdAt: string
}

export type LabelInput = z.output<typeof createLabel>
export type LabelPatch = z.output<typeof updateLabel>
export type MilestoneInput = z.output<typeof createMilestone>
export type MilestonePatch = z.output<typeof updateMilestone>

export interface Task extends TaskInput {
  id: string
  projectId: string
  version: number
  createdAt: string
  updatedAt: string
  /** Actor of the latest change, from the X-Actor header. Empty for tasks saved before history existed. */
  updatedBy: string
  /** Place in its Kanban lane, lower first; shared by all projects. */
  rank: number
  /** What the Agent split the work into. Ticking one off is no new version and leaves no trace in the history. */
  steps: TaskStep[]
}

export type EventKind = (typeof eventKinds)[number]
export type TaskField = keyof TaskInput
/** `from` and `to` are omitted for the long text fields description, result and verify. */
export interface TaskChange {
  field: TaskField
  from?: string
  to?: string
}

export interface TaskEvent {
  id: number
  taskId: string
  actor: string
  kind: EventKind
  body: string
  /** An Agent's comment that asks the owner something. */
  question: boolean
  /** Answers the question offers to pick from. */
  options: string[]
  /** The question, by event id, that this comment answers. */
  answerTo: number | null
  changes: TaskChange[]
  createdAt: string
}

export const logSources = ['board', 'update'] as const
export type LogSource = (typeof logSources)[number]
export const logQuery = z.strictObject({ source: z.enum(logSources).default('board') })
export const updateSystem = z.strictObject({ autoUpdate: z.boolean() })

export interface LogLine {
  /** Null for a line without a time, as a crash leaves. */
  at: string | null
  level: 'info' | 'warn' | 'error'
  message: string
}

/** Updates of the board's own code. */
export interface SystemUpdate {
  /** New commits are built and run by themselves. */
  auto: boolean
  /** The latest commit in the repository, or null when git cannot tell. */
  latest: { commit: string; subject: string; version: string } | null
  /** The latest commit is not the one running. */
  behind: boolean
  last: {
    state: 'building' | 'done' | 'failed'
    commit: string
    subject: string
    startedAt: string
    finishedAt: string | null
    error: string
  } | null
}

/** How the board itself is doing. */
export interface SystemReport {
  version: string
  /** The commit it was built from, or null when it runs straight from the repository. */
  commit: string | null
  /** Kept running in the background by launchd, so it can be restarted and updated from the board. */
  service: boolean
  startedAt: string
  node: string
  pid: number
  /** Since it started; errors are those the server is to blame for. */
  requests: { total: number; errors: number }
  /** Every few seconds, oldest first: memory in bytes, CPU in percent of one core. */
  samples: { at: string; memory: number; cpu: number }[]
  update: SystemUpdate
}

/** Disk space used, in bytes. */
export interface StorageReport {
  database: number
  /** Copies of the database kept next to it. */
  backups: number
  images: { count: number; bytes: number }
  /** What each project's tasks, history and images take up, largest first. */
  projects: { id: string; tasks: number; done: number; bytes: number }[]
  /** Finished tasks are deleted after this many days without a change; null keeps them. */
  retentionDays: number | null
}

/** Finished tasks that cleaning would delete, or did. */
export interface Finished {
  tasks: number
  bytes: number
}

/** An uploaded image; the text that shows it holds its Markdown. */
export interface Attachment {
  id: string
  name: string
  type: ImageType
  size: number
  createdAt: string
}

/** An MCP server that reported in recently: one per open Agent session. */
export interface AgentSession {
  sessionId: string
  actor: string
  /** The Agent tool, e.g. claude-code, as the MCP client names itself. */
  client: string
  /** Folder the Agent session runs in. */
  cwd: string
  connectedAt: string
  lastSeen: string
}

/** A task event with enough of its task to show it outside the task. */
export interface ActivityEvent extends TaskEvent {
  taskTitle: string
  projectId: string
}

/** What an Agent asked on a task and the owner has not answered yet. */
export interface Question {
  /** Id of the history entry that asks it. */
  id: number
  taskId: string
  actor: string
  body: string
  options: string[]
  createdAt: string
  /** An Agent is standing by for the answer and carries on as soon as it comes. */
  waiting: boolean
}

/** Work an Agent already started that the owner wants more of: sent back from review, or commented on since. */
export interface FollowUp {
  taskId: string
  reason: 'returned' | 'feedback'
  /** What the owner wrote, or '' for a task sent back without a note. */
  note: string
  createdAt: string
}

/** A status change with the note left with it: a hand-off into review, or a return from review. */
export interface Handoff {
  taskId: string
  actor: string
  note: string
  createdAt: string
}

export interface Workspace {
  /** The version of the server. */
  version: string
  projects: Project[]
  /** Suggestions waiting for the owner, oldest first. */
  contextNotes: ContextNote[]
  /** Documents of every project, the latest changed first. */
  documents: DocumentInfo[]
  /** Milestones of every project, in each project's order. */
  milestones: Milestone[]
  /** Labels of every project, by name. */
  labels: Label[]
  tasks: Task[]
  agents: AgentSession[]
  /** Latest events across all tasks, newest first. */
  activity: ActivityEvent[]
  /** One per task now in review that reached it through a change, rather than being created there. */
  handoffs: Handoff[]
  /** Unanswered questions on tasks to do or in progress, the longest waiting first. */
  questions: Question[]
  /** Tasks in progress whose latest status change sent them back from review, with the reason. */
  returns: Handoff[]
}
