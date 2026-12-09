import { z } from 'zod'

export const statuses = ['todo', 'in_progress', 'review', 'done'] as const
export const priorities = ['low', 'normal', 'high'] as const
export const assignees = ['unassigned', 'me', 'agent'] as const
export const defaultProjectColor = 'neutral'
export const projectColors = [defaultProjectColor, 'violet', 'blue', 'teal', 'orange', 'rose'] as const

const projectId = z
  .string()
  .trim()
  .toUpperCase()
  .regex(/^[A-Z][A-Z0-9]{0,7}$/, 'Mã dự án gồm 1–8 chữ cái hoặc chữ số và bắt đầu bằng chữ cái.')
const projectFields = z.strictObject({
  name: z.string().trim().min(1, 'Nhập tên dự án.').max(80, 'Tên dự án tối đa 80 ký tự.'),
  description: z.string().trim().max(500, 'Mô tả dự án tối đa 500 ký tự.'),
  repoPath: z.string().trim().max(1024),
  color: z.enum(projectColors),
})

export const createProject = projectFields.extend({
  id: projectId,
  description: projectFields.shape.description.default(''),
  repoPath: projectFields.shape.repoPath.default(''),
  color: projectFields.shape.color.default(defaultProjectColor),
})
export const updateProject = projectFields
  .partial()
  .refine((p) => Object.keys(p).length > 0, 'Cần ít nhất một thay đổi.')

const taskFields = z.strictObject({
  title: z.string().trim().min(1, 'Nhập tiêu đề công việc.').max(160, 'Tiêu đề tối đa 160 ký tự.'),
  description: z.string().max(32000, 'Mô tả tối đa 32.000 ký tự.'),
  result: z.string().max(32000, 'Kết quả tối đa 32.000 ký tự.'),
  status: z.enum(statuses),
  priority: z.enum(priorities),
  assignee: z.enum(assignees),
})

export const createTask = taskFields.extend({
  description: taskFields.shape.description.default(''),
  result: taskFields.shape.result.default(''),
  status: taskFields.shape.status.default('todo'),
  priority: taskFields.shape.priority.default('normal'),
  assignee: taskFields.shape.assignee.default('unassigned'),
})
export const updateTask = taskFields
  .partial()
  .extend({
    expectedVersion: z.number().int().positive().optional(),
  })
  .refine((p) => Object.keys(p).some((k) => k !== 'expectedVersion'), 'Cần ít nhất một thay đổi.')

export const taskQuery = z.strictObject({
  projectId: projectId.optional(),
  status: z.enum(statuses).optional(),
  assignee: z.enum(assignees).optional(),
})

export type Status = (typeof statuses)[number]
export type Priority = (typeof priorities)[number]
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
}

export interface Task extends TaskInput {
  id: string
  projectId: string
  version: number
  createdAt: string
  updatedAt: string
}

export interface Workspace {
  projects: Project[]
  tasks: Task[]
}
