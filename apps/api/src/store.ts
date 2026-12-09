import { mkdirSync, readFileSync } from 'node:fs'
import { dirname } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import type {
  Project,
  ProjectInput,
  ProjectPatch,
  Task,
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
  function asProject(row: Record<string, unknown>): Project {
    return { ...row, isDemo: Boolean(row.isDemo) } as Project
  }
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
  function insertTask(projectId: string, t: TaskInput) {
    const counter = db
      .prepare(
        'UPDATE projects SET nextNumber = nextNumber + 1 WHERE id = ? RETURNING nextNumber - 1 AS number',
      )
      .get(projectId)
    if (!counter) throw new StoreError(404, 'Không tìm thấy dự án.')
    const id = `${projectId}-${counter.number}`
    const now = new Date().toISOString()
    db.prepare(
      `INSERT INTO tasks (id, projectId, title, description, result, status, priority, assignee, createdAt, updatedAt)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    ).run(id, projectId, t.title, t.description, t.result, t.status, t.priority, t.assignee, now, now)
    return task(id)
  }

  try {
    transaction(() => {
      const version = db.prepare('PRAGMA user_version').get()?.user_version
      if (version === 1) return
      if (version !== 0) throw new Error('Phiên bản cơ sở dữ liệu mới hơn phiên bản ứng dụng.')
      db.exec(readFileSync(new URL('../migrations/001-initial.sql', import.meta.url), 'utf8'))
      if (seedDemo) {
        insertProject(demoProject, true)
        for (const example of demoTasks) insertTask(demoProject.id, example)
      }
      db.exec('PRAGMA user_version = 1')
    })
  } catch (error) {
    db.close()
    throw error
  }

  function projects() {
    return db
      .prepare(`SELECT ${projectColumns} FROM projects ORDER BY createdAt, id`)
      .all()
      .map(asProject)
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
    const where = clauses.length ? ' WHERE ' + clauses.join(' AND ') : ''
    return db
      .prepare('SELECT * FROM tasks' + where + ' ORDER BY rowid DESC')
      .all(...values) as unknown as Task[]
  }
  return {
    project,
    projects,
    task,
    tasks,
    close: () => db.close(),
    addProject: (p: ProjectInput) => transaction(() => insertProject(p)),
    addTask: (id: string, t: TaskInput) => transaction(() => insertTask(id, t)),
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
    editTask(id: string, changes: TaskPatch) {
      return transaction(() => {
        const current = task(id)
        if (changes.expectedVersion !== undefined && current.version !== changes.expectedVersion) {
          throw new StoreError(
            409,
            'Công việc đã được cập nhật. Hãy đọc lại phiên bản mới trước khi lưu.',
          )
        }
        const t = { ...current, ...changes }
        db.prepare(
          `UPDATE tasks SET title=?, description=?, result=?, status=?, priority=?, assignee=?,
          updatedAt=?, version=version+1 WHERE id=?`,
        ).run(
          t.title,
          t.description,
          t.result,
          t.status,
          t.priority,
          t.assignee,
          new Date().toISOString(),
          id,
        )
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
