import { mkdirSync, readdirSync, readFileSync } from 'node:fs'
import { dirname } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import type {
  ActivityEvent,
  Handoff,
  Project,
  ProjectInput,
  ProjectPatch,
  Task,
  TaskChange,
  TaskEvent,
  TaskField,
  TaskInput,
  TaskPatch,
  TaskQuery,
} from '@vibeboard/contracts'
import { demoProject, demoTasks } from './demo.ts'

export class StoreError extends Error {
  readonly statusCode: number
  constructor(statusCode: number, message: string) {
    super(message)
    this.statusCode = statusCode
  }
}

const migrationsDir = new URL('../migrations/', import.meta.url)
// Files are named 001-name.sql, 002-name.sql… and each number becomes PRAGMA user_version once applied.
const migrations = readdirSync(migrationsDir)
  .filter((name) => /^\d{3}-[\w-]+\.sql$/.test(name))
  .toSorted()
migrations.forEach((name, index) => {
  if (Number(name.slice(0, 3)) !== index + 1) throw new Error(`Migration ${name} không đúng thứ tự.`)
})

const taskFields = ['title', 'description', 'result', 'status', 'priority', 'assignee'] as const satisfies TaskField[]
const longFields = new Set<TaskField>(['description', 'result'])
const seedActor = 'vibeboard'

function asProject(row: Record<string, unknown>): Project {
  return { ...row, isDemo: Boolean(row.isDemo) } as Project
}

function asEvent(row: Record<string, unknown>): TaskEvent {
  return { ...row, changes: JSON.parse(row.changes as string) } as TaskEvent
}

export function openStore(filename: string, seedDemo = true) {
  if (filename !== ':memory:') mkdirSync(dirname(filename), { recursive: true })
  const db = new DatabaseSync(filename)
  db.exec('PRAGMA busy_timeout = 5000; PRAGMA foreign_keys = ON; PRAGMA journal_mode = WAL;')

  function transaction<T>(work: () => T): T {
    db.exec('BEGIN IMMEDIATE')
    try {
      const value = work()
      db.exec('COMMIT')
      return value
    } catch (error) {
      db.exec('ROLLBACK')
      throw error
    }
  }

  const projectColumns = 'id, name, description, repoPath, color, isDemo, createdAt'
  function project(id: string) {
    const row = db.prepare(`SELECT ${projectColumns} FROM projects WHERE id = ?`).get(id)
    if (!row) throw new StoreError(404, 'Không tìm thấy dự án.')
    return asProject(row)
  }
  function task(id: string) {
    const row = db.prepare('SELECT * FROM tasks WHERE id = ?').get(id)
    if (!row) throw new StoreError(404, 'Không tìm thấy công việc.')
    return row as unknown as Task
  }
  function insertProject(p: ProjectInput, isDemo = false) {
    if (db.prepare('SELECT 1 FROM projects WHERE id = ?').get(p.id))
      throw new StoreError(409, 'Mã dự án đã được sử dụng.')
    db.prepare(
      'INSERT INTO projects (id, name, description, repoPath, color, createdAt, isDemo) VALUES (?, ?, ?, ?, ?, ?, ?)',
    ).run(p.id, p.name, p.description, p.repoPath, p.color, new Date().toISOString(), Number(isDemo))
    return project(p.id)
  }
  function insertEvent(taskId: string, actor: string, kind: TaskEvent['kind'], body = '', changes: TaskChange[] = []) {
    const row = db
      .prepare(
        'INSERT INTO task_events (taskId, actor, kind, body, changes, createdAt) VALUES (?, ?, ?, ?, ?, ?) RETURNING *',
      )
      .get(taskId, actor, kind, body, JSON.stringify(changes), new Date().toISOString())
    return asEvent(row!)
  }
  function insertTask(projectId: string, t: TaskInput, actor: string) {
    const counter = db
      .prepare('UPDATE projects SET nextNumber = nextNumber + 1 WHERE id = ? RETURNING nextNumber - 1 AS number')
      .get(projectId)
    if (!counter) throw new StoreError(404, 'Không tìm thấy dự án.')
    const id = `${projectId}-${counter.number}`
    const now = new Date().toISOString()
    db.prepare(
      `INSERT INTO tasks (id, projectId, title, description, result, status, priority, assignee, createdAt, updatedAt, updatedBy)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    ).run(id, projectId, t.title, t.description, t.result, t.status, t.priority, t.assignee, now, now, actor)
    insertEvent(id, actor, 'created')
    return task(id)
  }

  try {
    transaction(() => {
      const version = Number(db.prepare('PRAGMA user_version').get()?.user_version ?? 0)
      if (version > migrations.length) throw new Error('Phiên bản cơ sở dữ liệu mới hơn phiên bản ứng dụng.')
      if (version === migrations.length) return
      for (const name of migrations.slice(version)) db.exec(readFileSync(new URL(name, migrationsDir), 'utf8'))
      if (version === 0 && seedDemo) {
        insertProject(demoProject, true)
        for (const example of demoTasks) insertTask(demoProject.id, example, seedActor)
      }
      db.exec(`PRAGMA user_version = ${migrations.length}`)
    })
  } catch (error) {
    db.close()
    throw error
  }

  function projects() {
    return db.prepare(`SELECT ${projectColumns} FROM projects ORDER BY createdAt, id`).all().map(asProject)
  }
  function tasks(filters: TaskQuery = {}) {
    const clauses: string[] = []
    const values: string[] = []
    for (const key of ['projectId', 'status', 'assignee'] as const) {
      if (filters[key] !== undefined) {
        clauses.push(`${key} = ?`)
        values.push(filters[key])
      }
    }
    if (filters.updatedSince !== undefined) {
      clauses.push('updatedAt > ?')
      values.push(new Date(filters.updatedSince).toISOString())
    }
    const where = clauses.length ? ' WHERE ' + clauses.join(' AND ') : ''
    return db.prepare('SELECT * FROM tasks' + where + ' ORDER BY rowid DESC').all(...values) as unknown as Task[]
  }
  return {
    project,
    projects,
    task,
    tasks,
    close: () => db.close(),
    addProject: (p: ProjectInput) => transaction(() => insertProject(p)),
    addTask: (id: string, t: TaskInput, actor: string) => transaction(() => insertTask(id, t, actor)),
    handoffs(): Handoff[] {
      const rows = db
        .prepare(
          `SELECT e.taskId, e.actor, e.body AS note, e.createdAt FROM task_events e JOIN tasks t ON t.id = e.taskId
          WHERE t.status = 'review' AND e.kind = 'updated' AND EXISTS (
            SELECT 1 FROM json_each(e.changes) c
            WHERE c.value ->> 'field' = 'status' AND c.value ->> 'to' = 'review'
          )
          ORDER BY e.id`,
        )
        .all() as unknown as Handoff[]
      // Later rows win, so a task sent back and handed off again shows its latest hand-off.
      return [...new Map(rows.map((row) => [row.taskId, row])).values()]
    },
    returns(): Handoff[] {
      const rows = db
        .prepare(
          `SELECT e.taskId, e.actor, e.body AS note, e.createdAt, c.value ->> 'from' AS previous
          FROM task_events e JOIN tasks t ON t.id = e.taskId, json_each(e.changes) c
          WHERE t.status = 'in_progress' AND e.kind = 'updated' AND c.value ->> 'field' = 'status'
          ORDER BY e.id`,
        )
        .all() as unknown as (Handoff & { previous: string })[]
      const latest = new Map(rows.map((row) => [row.taskId, row]))
      return [...latest.values()]
        .filter((row) => row.previous === 'review')
        .map(({ previous: _previous, ...note }) => note)
    },
    recentEvents(limit: number) {
      return db
        .prepare(
          `SELECT e.*, t.title AS taskTitle, t.projectId FROM task_events e JOIN tasks t ON t.id = e.taskId
          ORDER BY e.id DESC LIMIT ?`,
        )
        .all(limit)
        .map((row) => asEvent(row) as ActivityEvent)
    },
    events(id: string) {
      task(id)
      return db.prepare('SELECT * FROM task_events WHERE taskId = ? ORDER BY id').all(id).map(asEvent)
    },
    addComment(id: string, body: string, actor: string) {
      return transaction(() => {
        task(id)
        return insertEvent(id, actor, 'comment', body)
      })
    },
    editProject(id: string, changes: ProjectPatch) {
      return transaction(() => {
        const p = { ...project(id), ...changes }
        db.prepare('UPDATE projects SET name=?, description=?, repoPath=?, color=? WHERE id=?').run(
          p.name,
          p.description,
          p.repoPath,
          p.color,
          id,
        )
        return project(id)
      })
    },
    editTask(id: string, { expectedVersion, comment = '', ...changes }: TaskPatch, actor: string) {
      return transaction(() => {
        const current = task(id)
        if (expectedVersion !== undefined && current.version !== expectedVersion) {
          throw new StoreError(409, 'Công việc đã được cập nhật. Hãy đọc lại phiên bản mới trước khi lưu.')
        }
        const t = { ...current, ...changes }
        const diff: TaskChange[] = taskFields
          .filter((field) => t[field] !== current[field])
          .map((field) => (longFields.has(field) ? { field } : { field, from: current[field], to: t[field] }))
        db.prepare(
          `UPDATE tasks SET title=?, description=?, result=?, status=?, priority=?, assignee=?,
          updatedAt=?, updatedBy=?, version=version+1 WHERE id=?`,
        ).run(t.title, t.description, t.result, t.status, t.priority, t.assignee, new Date().toISOString(), actor, id)
        if (diff.length) insertEvent(id, actor, 'updated', comment, diff)
        else if (comment) insertEvent(id, actor, 'comment', comment)
        return task(id)
      })
    },
    deleteTask(id: string) {
      if (!db.prepare('DELETE FROM tasks WHERE id = ?').run(id).changes)
        throw new StoreError(404, 'Không tìm thấy công việc.')
    },
    deleteProject(id: string) {
      if (!db.prepare('DELETE FROM projects WHERE id = ?').run(id).changes)
        throw new StoreError(404, 'Không tìm thấy dự án.')
    },
  }
}
