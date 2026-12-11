import { randomUUID } from 'node:crypto'
import { mkdirSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import {
  addToContext,
  attachmentIds,
  contextNoteLimits,
  documentLimits,
  projectLimits,
  defaultProjectColor,
  exportFormat,
  imageLimits,
  nameKey,
  ownerActor,
  taskMatches,
} from '@vibeboard/contracts'
import type {
  ActivityEvent,
  Attachment,
  ContextNote,
  DocumentDetail,
  DocumentInfo,
  DocumentNote,
  DocumentVersion,
  Finished,
  FollowUp,
  Handoff,
  ImageType,
  ImportSummary,
  Label,
  LabelInput,
  LabelPatch,
  Milestone,
  MilestoneInput,
  MilestonePatch,
  Project,
  ProjectExport,
  ProjectImport,
  ProjectInput,
  ProjectPatch,
  Question,
  StorageReport,
  Task,
  TaskChange,
  TaskEvent,
  TaskField,
  TaskInput,
  TaskPatch,
  TaskQuery,
  TaskStep,
} from '@vibeboard/contracts'
import { demoActiveMilestone, demoLabels, demoMilestones, demoProject, demoTasks } from './demo.ts'

/** Times and history a task keeps when it comes from an export. */
type ImportedTask = Pick<ProjectImport['tasks'][number], 'createdAt' | 'updatedAt' | 'updatedBy' | 'events'>

/** An image's type, read from its first bytes rather than trusted from its name or headers. */
function imageType(data: Buffer): ImageType | undefined {
  if (data.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return 'image/png'
  if (data.subarray(0, 3).equals(Buffer.from([0xff, 0xd8, 0xff]))) return 'image/jpeg'
  if (/^GIF8[79]a/.test(data.toString('latin1', 0, 6))) return 'image/gif'
  if (data.toString('latin1', 0, 4) === 'RIFF' && data.toString('latin1', 8, 12) === 'WEBP') return 'image/webp'
  return undefined
}

function fileSize(path: string) {
  return statSync(path, { throwIfNoEntry: false })?.size ?? 0
}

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

const taskFields = [
  'title',
  'description',
  'result',
  'verify',
  'status',
  'priority',
  'assignee',
  'milestone',
  'labels',
  'dueDate',
] as const satisfies TaskField[]
const longFields = new Set<TaskField>(['description', 'result', 'verify'])

/** How a field's value reads in the task history: names for milestones and labels, '' for none. */
function shown(value: unknown) {
  if (Array.isArray(value)) return value.join(', ')
  return value === null || value === undefined ? '' : String(value)
}

function asMilestone(row: Record<string, unknown>): Milestone {
  const { nameKey: _key, ...milestone } = row
  return { ...milestone, closed: Boolean(row.closed) } as Milestone
}
const seedActor = 'vibeboard'

function asProject(row: Record<string, unknown>): Project {
  return { ...row, isDemo: Boolean(row.isDemo) } as Project
}

function asTask(row: Record<string, unknown>): Task {
  const { milestoneId: _milestoneId, ...task } = row
  return {
    ...task,
    labels: JSON.parse(row.labels as string),
    steps: JSON.parse(row.steps as string),
  } as unknown as Task
}

function asLabel(row: Record<string, unknown>): Label {
  const { nameKey: _key, ...label } = row
  return label as unknown as Label
}

/** Orders names the way the store lists labels: by their lowercase form. */
function byKey(a: string, b: string) {
  return nameKey(a) < nameKey(b) ? -1 : nameKey(a) > nameKey(b) ? 1 : 0
}

function asEvent(row: Record<string, unknown>): TaskEvent {
  return {
    ...row,
    question: Boolean(row.question),
    options: JSON.parse(row.options as string),
    changes: JSON.parse(row.changes as string),
  } as TaskEvent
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

  const projectSelect = `SELECT p.id, p.name, p.description, p.repoPath, p.color, p.isDemo, p.createdAt, p.context,
    m.name AS activeMilestone FROM projects p LEFT JOIN milestones m ON m.id = p.activeMilestoneId`
  // A task with its milestone and labels by name; ids stay inside the store.
  const taskSelect = `SELECT t.*, m.name AS milestone, (
      SELECT json_group_array(name) FROM (
        SELECT l.name FROM task_labels tl JOIN labels l ON l.id = tl.labelId WHERE tl.taskId = t.id ORDER BY l.nameKey
      )
    ) AS labels
    FROM tasks t LEFT JOIN milestones m ON m.id = t.milestoneId`
  function project(id: string) {
    const row = db.prepare(`${projectSelect} WHERE p.id = ?`).get(id)
    if (!row) throw new StoreError(404, 'Không tìm thấy dự án.')
    return asProject(row)
  }
  function contextNote(id: number) {
    const row = db.prepare('SELECT * FROM context_notes WHERE id = ?').get(id)
    if (!row) throw new StoreError(404, 'Không tìm thấy đề xuất, có thể đã được xử lý.')
    return row as unknown as ContextNote
  }
  function task(id: string) {
    const row = db.prepare(`${taskSelect} WHERE t.id = ?`).get(id)
    if (!row) throw new StoreError(404, 'Không tìm thấy công việc.')
    return asTask(row)
  }
  function milestone(id: number) {
    const row = db.prepare('SELECT * FROM milestones WHERE id = ?').get(id)
    if (!row) throw new StoreError(404, 'Không tìm thấy mốc.')
    return asMilestone(row)
  }
  function milestones(projectId?: string) {
    const rows = projectId
      ? db.prepare('SELECT * FROM milestones WHERE projectId = ? ORDER BY position, id').all(projectId)
      : db.prepare('SELECT * FROM milestones ORDER BY projectId, position, id').all()
    return rows.map(asMilestone)
  }
  /** The id of the project's milestone with this name, whatever its case; 400 naming the valid ones if none. */
  function milestoneId(projectId: string, name: string | null) {
    if (name === null) return null
    const row = db
      .prepare('SELECT id FROM milestones WHERE projectId = ? AND nameKey = ?')
      .get(projectId, nameKey(name))
    if (row) return Number(row.id)
    const names = milestones(projectId).map((m) => m.name)
    throw new StoreError(
      400,
      `Dự án ${projectId} không có mốc "${name}". ` +
        (names.length ? `Mốc hợp lệ: ${names.join(', ')}.` : 'Dự án chưa có mốc nào.'),
    )
  }
  function assertFreeName(projectId: string, name: string, except?: number) {
    const row = db
      .prepare('SELECT id FROM milestones WHERE projectId = ? AND nameKey = ?')
      .get(projectId, nameKey(name))
    if (row && Number(row.id) !== except) throw new StoreError(409, `Dự án đã có mốc "${name}".`)
  }
  function insertMilestone(projectId: string, input: MilestoneInput) {
    assertFreeName(projectId, input.name)
    const position = Number(
      db.prepare('SELECT count(*) AS n FROM milestones WHERE projectId = ?').get(projectId)?.n ?? 0,
    )
    const row = db
      .prepare(
        `INSERT INTO milestones (projectId, name, nameKey, position, dueDate, closed, createdAt)
        VALUES (?, ?, ?, ?, ?, ?, ?) RETURNING *`,
      )
      .get(
        projectId,
        input.name,
        nameKey(input.name),
        position,
        input.dueDate,
        Number(input.closed),
        new Date().toISOString(),
      )
    return asMilestone(row!)
  }
  function label(id: number) {
    const row = db.prepare('SELECT * FROM labels WHERE id = ?').get(id)
    if (!row) throw new StoreError(404, 'Không tìm thấy nhãn.')
    return asLabel(row)
  }
  function labels(projectId?: string) {
    const rows = projectId
      ? db.prepare('SELECT * FROM labels WHERE projectId = ? ORDER BY nameKey').all(projectId)
      : db.prepare('SELECT * FROM labels ORDER BY projectId, nameKey').all()
    return rows.map(asLabel)
  }
  /** Ids of the project's labels with these names, in any case; 400 naming the unknown ones and the valid ones. */
  function labelIds(projectId: string, names: string[]) {
    const known = new Map(labels(projectId).map((l) => [nameKey(l.name), l]))
    const unknown = names.filter((name) => !known.has(nameKey(name)))
    if (unknown.length) {
      const valid = [...known.values()].map((l) => l.name)
      throw new StoreError(
        400,
        `Dự án ${projectId} không có nhãn ${unknown.map((name) => `"${name}"`).join(', ')}. ` +
          (valid.length ? `Nhãn hợp lệ: ${valid.join(', ')}.` : 'Dự án chưa có nhãn nào.'),
      )
    }
    return [...new Set(names.map((name) => known.get(nameKey(name))!.id))]
  }
  function setLabels(taskId: string, ids: number[]) {
    db.prepare('DELETE FROM task_labels WHERE taskId = ?').run(taskId)
    const link = db.prepare('INSERT INTO task_labels (taskId, labelId) VALUES (?, ?)')
    for (const id of ids) link.run(taskId, id)
  }
  function insertLabel(projectId: string, input: LabelInput) {
    const taken = db
      .prepare('SELECT 1 FROM labels WHERE projectId = ? AND nameKey = ?')
      .get(projectId, nameKey(input.name))
    if (taken) throw new StoreError(409, `Dự án đã có nhãn "${input.name}".`)
    const row = db
      .prepare('INSERT INTO labels (projectId, name, nameKey, color, createdAt) VALUES (?, ?, ?, ?, ?) RETURNING *')
      .get(projectId, input.name, nameKey(input.name), input.color, new Date().toISOString())
    return asLabel(row!)
  }
  /** Writes positions 0, 1, 2… in the given order. */
  function renumber(ids: number[]) {
    const update = db.prepare('UPDATE milestones SET position = ? WHERE id = ?')
    ids.forEach((id, position) => update.run(position, id))
  }
  function insertProject(p: ProjectInput, isDemo = false) {
    if (db.prepare('SELECT 1 FROM projects WHERE id = ?').get(p.id))
      throw new StoreError(409, 'Mã dự án đã được sử dụng.')
    db.prepare(
      'INSERT INTO projects (id, name, description, repoPath, color, createdAt, isDemo) VALUES (?, ?, ?, ?, ?, ?, ?)',
    ).run(p.id, p.name, p.description, p.repoPath, p.color, new Date().toISOString(), Number(isDemo))
    return project(p.id)
  }
  function insertEvent(
    taskId: string,
    actor: string,
    kind: TaskEvent['kind'],
    body = '',
    changes: TaskChange[] = [],
    createdAt = new Date().toISOString(),
    {
      question = false,
      options = [],
      answerTo = null,
    }: Partial<Pick<TaskEvent, 'question' | 'options' | 'answerTo'>> = {},
  ) {
    const row = db
      .prepare(
        'INSERT INTO task_events (taskId, actor, kind, body, changes, createdAt, question, options, answerTo) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?) RETURNING *',
      )
      .get(
        taskId,
        actor,
        kind,
        body,
        JSON.stringify(changes),
        createdAt,
        Number(question),
        JSON.stringify(options),
        answerTo,
      )
    return asEvent(row!)
  }
  /** A rank above every task now in `status`: new and newly moved tasks show at the top of their lane. */
  function topRank(status: string) {
    const row = db.prepare('SELECT min(rank) AS low FROM tasks WHERE status = ?').get(status)
    return row?.low === null || row?.low === undefined ? 0 : Number(row.low) - 1
  }
  /** Ranks 0, 1, 2… for a lane, in its current order, when two neighbours got too close to fit another between. */
  function respace(status: string) {
    const ids = db.prepare('SELECT id FROM tasks WHERE status = ? ORDER BY rank, rowid DESC').all(status)
    const update = db.prepare('UPDATE tasks SET rank = ? WHERE id = ?')
    ids.forEach((row, index) => update.run(index, row.id as string))
  }
  /** The rank that puts task `moving` right before `before` in the `status` lane, or last with null. */
  function rankBefore(status: string, before: string | null, moving: string): number {
    if (before === null) {
      const row = db.prepare('SELECT max(rank) AS high FROM tasks WHERE status = ? AND id != ?').get(status, moving)
      return row?.high === null || row?.high === undefined ? 0 : Number(row.high) + 1
    }
    if (before === moving) throw new StoreError(400, 'placeBefore không thể là chính công việc đang di chuyển.')
    const next = db.prepare('SELECT status, rank FROM tasks WHERE id = ?').get(before)
    if (!next) throw new StoreError(400, `placeBefore: không tìm thấy công việc ${before}.`)
    if (next.status !== status)
      throw new StoreError(400, `placeBefore: ${before} ở cột khác, cần một công việc trong cột ${status}.`)
    const target = Number(next.rank)
    const prev = db
      .prepare('SELECT max(rank) AS low FROM tasks WHERE status = ? AND rank < ? AND id != ?')
      .get(status, target, moving)
    const low = prev?.low === null || prev?.low === undefined ? null : Number(prev.low)
    if (low === null) return target - 1
    if (target - low > 1e-9) return (low + target) / 2
    respace(status)
    return rankBefore(status, before, moving)
  }

  /** `imported` keeps a task's times and history from an export instead of starting them now. */
  // What a task takes up: its text, its history and its images, in bytes.
  const taskBytes = `(
    octet_length(t.title) + octet_length(t.description) + octet_length(t.result) + octet_length(t.verify)
    + coalesce((SELECT sum(octet_length(body) + octet_length(changes)) FROM task_events WHERE taskId = t.id), 0)
    + coalesce((SELECT sum(length(data)) FROM attachments WHERE taskId = t.id), 0)
  )`
  const finishedWhere = `t.status = 'done' AND t.updatedAt <= ? AND (? = '' OR t.projectId = ?)
    AND NOT EXISTS (SELECT 1 FROM task_events WHERE taskId = t.id AND createdAt > ?)`
  function finishedValues(days: number, projectId = '') {
    const cutoff = new Date(Date.now() - days * 24 * 60 * 60 * 1000).toISOString()
    return [cutoff, projectId, projectId, cutoff]
  }
  function retentionDays() {
    const row = db.prepare("SELECT value FROM settings WHERE key = 'retentionDays'").get()
    return row ? Number(row.value) : null
  }

  function insertAttachment(name: string, data: Buffer): Attachment {
    const type = imageType(data)
    if (!type) throw new StoreError(400, 'Chỉ nhận ảnh PNG, JPEG, WebP hoặc GIF.')
    if (data.length > imageLimits.bytes) throw new StoreError(413, 'Ảnh tối đa 10 MB.')
    const image = {
      id: randomUUID(),
      name: name.trim().slice(0, imageLimits.name) || 'Ảnh',
      type,
      size: data.length,
      createdAt: new Date().toISOString(),
    }
    db.prepare('INSERT INTO attachments (id, name, type, data, createdAt) VALUES (?, ?, ?, ?, ?)').run(
      image.id,
      image.name,
      type,
      data,
      image.createdAt,
    )
    return image
  }
  /** Images just uploaded belong to the first task whose text shows them, and go when it is deleted. */
  function linkAttachments(taskId: string, ...texts: string[]) {
    for (const id of attachmentIds(...texts))
      db.prepare('UPDATE attachments SET taskId = ? WHERE id = ? AND taskId IS NULL AND documentId IS NULL').run(
        taskId,
        id,
      )
  }
  // Not an edit of the task: an owner editing or approving it meanwhile is not interrupted by a new version.
  function setSteps(id: string, steps: TaskStep[]) {
    db.prepare('UPDATE tasks SET steps = ? WHERE id = ?').run(JSON.stringify(steps), id)
  }
  /** Images uploaded for a document go when it is deleted. */
  function linkToDocument(id: number, body: string) {
    for (const image of attachmentIds(body))
      db.prepare('UPDATE attachments SET documentId = ? WHERE id = ? AND taskId IS NULL AND documentId IS NULL').run(
        id,
        image,
      )
  }
  const documentFields = `id, projectId, taskId, title, actor, createdAt, updatedAt, readAt IS NULL AS unread,
    (SELECT count(*) FROM document_notes n WHERE n.documentId = documents.id AND n.resolved = 0) AS openNotes`
  function asDocument(row: Record<string, unknown>) {
    return { ...row, unread: Boolean(row.unread) } as unknown as DocumentInfo
  }
  function document(id: number): DocumentDetail {
    const row = db.prepare(`SELECT ${documentFields}, body FROM documents WHERE id = ?`).get(id)
    if (!row) throw new StoreError(404, 'Không tìm thấy tài liệu.')
    return {
      ...asDocument(row),
      body: row.body as string,
      versions: db
        .prepare('SELECT id, actor, createdAt FROM document_versions WHERE documentId = ? ORDER BY id DESC')
        .all(id) as unknown as DocumentVersion[],
      notes: db
        .prepare(
          'SELECT id, quote, before, body, createdAt, resolved FROM document_notes WHERE documentId = ? ORDER BY id',
        )
        .all(id)
        .map((note) => ({ ...note, resolved: Boolean(note.resolved) }) as unknown as DocumentNote),
    }
  }
  function documentVersion(id: number, version: number) {
    const row = db.prepare('SELECT body FROM document_versions WHERE id = ? AND documentId = ?').get(version, id)
    if (!row) throw new StoreError(404, 'Không tìm thấy bản này, có thể đã quá cũ.')
    return row.body as string
  }
  /** Puts a new text in a document and keeps the one it had. */
  function replaceText(current: DocumentDetail, body: string, actor: string) {
    const now = new Date().toISOString()
    db.prepare('INSERT INTO document_versions (documentId, body, actor, createdAt) VALUES (?, ?, ?, ?)').run(
      current.id,
      current.body,
      current.actor,
      current.updatedAt,
    )
    db.prepare(
      `DELETE FROM document_versions WHERE documentId = ? AND id NOT IN (
        SELECT id FROM document_versions WHERE documentId = ? ORDER BY id DESC LIMIT ${documentLimits.versions}
      )`,
    ).run(current.id, current.id)
    db.prepare('UPDATE documents SET body = ?, actor = ?, updatedAt = ?, readAt = ? WHERE id = ?').run(
      body,
      actor,
      now,
      actor === ownerActor ? now : null,
      current.id,
    )
  }
  function documentNote(id: number) {
    const row = db.prepare('SELECT documentId FROM document_notes WHERE id = ?').get(id)
    if (!row) throw new StoreError(404, 'Không tìm thấy góp ý.')
    return Number(row.documentId)
  }
  /** Follows a task's status: the session that starts it holds it, and nobody does once no Agent is working on it. */
  function updateClaim(t: Task, started: boolean, actor: string, sessionId?: string) {
    if (t.status !== 'in_progress' || t.assignee !== 'agent')
      db.prepare('DELETE FROM task_claims WHERE taskId = ?').run(t.id)
    else if (started && sessionId && actor !== ownerActor)
      db.prepare('INSERT OR REPLACE INTO task_claims (taskId, sessionId, actor) VALUES (?, ?, ?)').run(
        t.id,
        sessionId,
        actor,
      )
  }
  function insertTask(projectId: string, t: TaskInput, actor: string, imported?: ImportedTask) {
    const counter = db
      .prepare('UPDATE projects SET nextNumber = nextNumber + 1 WHERE id = ? RETURNING nextNumber - 1 AS number')
      .get(projectId)
    if (!counter) throw new StoreError(404, 'Không tìm thấy dự án.')
    const id = `${projectId}-${counter.number}`
    const now = new Date().toISOString()
    const createdAt = imported ? new Date(imported.createdAt).toISOString() : now
    const updatedAt = imported ? new Date(imported.updatedAt).toISOString() : now
    db.prepare(
      `INSERT INTO tasks (id, projectId, title, description, result, verify, status, priority, assignee, milestoneId,
      dueDate, createdAt, updatedAt, updatedBy, rank) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    ).run(
      id,
      projectId,
      t.title,
      t.description,
      t.result,
      t.verify,
      t.status,
      t.priority,
      t.assignee,
      milestoneId(projectId, t.milestone),
      t.dueDate,
      createdAt,
      updatedAt,
      imported?.updatedBy || actor,
      topRank(t.status),
    )
    setLabels(id, labelIds(projectId, t.labels))
    linkAttachments(id, t.description, t.result, t.verify, ...(imported?.events ?? []).map((e) => e.body))
    if (!imported?.events.length) insertEvent(id, actor, 'created', '', [], createdAt)
    for (const e of imported?.events ?? [])
      insertEvent(id, e.actor, e.kind, e.body, e.changes, new Date(e.createdAt).toISOString(), e)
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
        for (const example of demoMilestones) insertMilestone(demoProject.id, example)
        for (const example of demoLabels) insertLabel(demoProject.id, example)
        db.prepare('UPDATE projects SET activeMilestoneId = ? WHERE id = ?').run(
          milestoneId(demoProject.id, demoActiveMilestone),
          demoProject.id,
        )
        for (const example of demoTasks) insertTask(demoProject.id, example, seedActor)
      }
      db.exec(`PRAGMA user_version = ${migrations.length}`)
      // Images uploaded into a text that was never saved.
      db.prepare('DELETE FROM attachments WHERE taskId IS NULL AND documentId IS NULL AND createdAt < ?').run(
        new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString(),
      )
    })
  } catch (error) {
    db.close()
    throw error
  }

  function projects() {
    return db.prepare(`${projectSelect} ORDER BY p.createdAt, p.id`).all().map(asProject)
  }
  function tasks(filters: TaskQuery = {}) {
    const clauses: string[] = []
    const values: string[] = []
    for (const key of ['projectId', 'status', 'assignee'] as const) {
      if (filters[key] !== undefined) {
        clauses.push(`t.${key} = ?`)
        values.push(filters[key])
      }
    }
    if (filters.updatedSince !== undefined) {
      clauses.push('t.updatedAt > ?')
      values.push(new Date(filters.updatedSince).toISOString())
    }
    if (filters.milestone !== undefined) {
      if (filters.milestone.toLowerCase() === 'none') clauses.push('t.milestoneId IS NULL')
      else {
        clauses.push('m.nameKey = ?')
        values.push(nameKey(filters.milestone))
      }
    }
    if (filters.label?.length) {
      clauses.push(
        `EXISTS (SELECT 1 FROM task_labels tl JOIN labels l ON l.id = tl.labelId
        WHERE tl.taskId = t.id AND l.nameKey IN (${filters.label.map(() => '?').join(', ')}))`,
      )
      values.push(...filters.label.map(nameKey))
    }
    if (filters.dueBefore !== undefined) {
      clauses.push('t.dueDate IS NOT NULL AND t.dueDate <= ?')
      values.push(filters.dueBefore)
    }
    const where = clauses.length ? ' WHERE ' + clauses.join(' AND ') : ''
    const found = db
      .prepare(taskSelect + where + ' ORDER BY t.rowid DESC')
      .all(...values)
      .map(asTask)
    // Accent-insensitive words are matched here rather than in SQL, the same way the board does.
    return filters.q ? found.filter((task) => taskMatches(task, filters.q!)) : found
  }
  return {
    project,
    projects,
    task,
    tasks,
    milestones(projectId?: string) {
      if (projectId) project(projectId)
      return milestones(projectId)
    },
    addMilestone(projectId: string, input: MilestoneInput) {
      return transaction(() => {
        project(projectId)
        return insertMilestone(projectId, input)
      })
    },
    editMilestone(id: number, changes: MilestonePatch) {
      return transaction(() => {
        const current = milestone(id)
        if (changes.name !== undefined) assertFreeName(current.projectId, changes.name, id)
        const m = { ...current, ...changes }
        db.prepare('UPDATE milestones SET name = ?, nameKey = ?, dueDate = ?, closed = ? WHERE id = ?').run(
          m.name,
          nameKey(m.name),
          m.dueDate,
          Number(m.closed),
          id,
        )
        if (changes.position !== undefined) {
          const order = milestones(current.projectId)
            .map((item) => item.id)
            .filter((other) => other !== id)
          order.splice(Math.min(changes.position, order.length), 0, id)
          renumber(order)
        }
        return milestone(id)
      })
    },
    labels(projectId?: string) {
      if (projectId) project(projectId)
      return labels(projectId)
    },
    addLabel(projectId: string, input: LabelInput) {
      return transaction(() => {
        project(projectId)
        return insertLabel(projectId, input)
      })
    },
    editLabel(id: number, changes: LabelPatch) {
      return transaction(() => {
        const current = label(id)
        const l = { ...current, ...changes }
        if (changes.name !== undefined) {
          const row = db
            .prepare('SELECT id FROM labels WHERE projectId = ? AND nameKey = ?')
            .get(current.projectId, nameKey(changes.name))
          if (row && Number(row.id) !== id) throw new StoreError(409, `Dự án đã có nhãn "${changes.name}".`)
        }
        db.prepare('UPDATE labels SET name = ?, nameKey = ?, color = ? WHERE id = ?').run(
          l.name,
          nameKey(l.name),
          l.color,
          id,
        )
        return label(id)
      })
    },
    deleteLabel(id: number) {
      label(id)
      db.prepare('DELETE FROM labels WHERE id = ?').run(id)
    },
    deleteMilestone(id: number) {
      transaction(() => {
        const current = milestone(id)
        db.prepare('DELETE FROM milestones WHERE id = ?').run(id)
        renumber(milestones(current.projectId).map((item) => item.id))
      })
    },
    close: () => db.close(),
    addProject: (p: ProjectInput) => transaction(() => insertProject(p)),
    addTask: (id: string, t: TaskInput, actor: string, sessionId?: string) =>
      transaction(() => {
        const created = insertTask(id, t, actor)
        updateClaim(created, true, actor, sessionId)
        return created
      }),
    documents(projectId?: string): DocumentInfo[] {
      if (projectId !== undefined) project(projectId)
      return db
        .prepare(
          `SELECT ${documentFields} FROM documents WHERE ? = '' OR projectId = ? ORDER BY updatedAt DESC, id DESC`,
        )
        .all(projectId ?? '', projectId ?? '')
        .map(asDocument)
    },
    document,
    saveDocument(
      projectId: string,
      {
        id,
        title,
        body,
        taskId,
        resolves = [],
      }: { id?: number; title: string; body: string; taskId?: string; resolves?: number[] },
      actor: string,
    ): DocumentDetail {
      return transaction(() => {
        project(projectId)
        if (taskId !== undefined && task(taskId).projectId !== projectId)
          throw new StoreError(400, `${taskId} không thuộc dự án ${projectId}.`)
        const now = new Date().toISOString()
        const read = actor === ownerActor ? now : null
        const same = db
          .prepare('SELECT id FROM documents WHERE projectId = ? AND titleKey = ?')
          .get(projectId, nameKey(title))
        const target = id ?? (same ? Number(same.id) : undefined)
        if (target === undefined) {
          const row = db
            .prepare(
              `INSERT INTO documents (projectId, taskId, title, titleKey, body, actor, createdAt, updatedAt, readAt)
              VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?) RETURNING id`,
            )
            .get(projectId, taskId ?? null, title, nameKey(title), body, actor, now, now, read)!
          linkToDocument(Number(row.id), body)
          return document(Number(row.id))
        }
        const current = document(target)
        if (current.projectId !== projectId) throw new StoreError(404, 'Không tìm thấy tài liệu trong dự án này.')
        if (same && Number(same.id) !== target) throw new StoreError(409, `Dự án đã có tài liệu khác tên "${title}".`)
        if (taskId !== undefined) db.prepare('UPDATE documents SET taskId = ? WHERE id = ?').run(taskId, target)
        if (current.body !== body) replaceText(current, body, actor)
        for (const note of resolves)
          db.prepare('UPDATE document_notes SET resolved = 1 WHERE id = ? AND documentId = ?').run(note, target)
        // Found by its title it keeps the spelling it has; only by id is it renamed.
        if (id !== undefined)
          db.prepare('UPDATE documents SET title = ?, titleKey = ? WHERE id = ?').run(title, nameKey(title), target)
        linkToDocument(target, body)
        return document(target)
      })
    },
    readDocument(id: number) {
      document(id)
      db.prepare('UPDATE documents SET readAt = ? WHERE id = ?').run(new Date().toISOString(), id)
    },
    documentVersion,
    /** Brings back an older text as the newest, so nothing is lost by it. */
    restoreDocument(id: number, version: number, actor: string) {
      return transaction(() => {
        const current = document(id)
        const body = documentVersion(id, version)
        if (body !== current.body) replaceText(current, body, actor)
        return document(id)
      })
    },
    addDocumentNote(id: number, { quote, before, body }: { quote: string; before: string; body: string }) {
      return transaction(() => {
        document(id)
        db.prepare(
          'INSERT INTO document_notes (documentId, quote, before, body, createdAt) VALUES (?, ?, ?, ?, ?)',
        ).run(id, quote, before, body, new Date().toISOString())
        return document(id)
      })
    },
    resolveDocumentNote(id: number, resolved: boolean) {
      const owner = documentNote(id)
      db.prepare('UPDATE document_notes SET resolved = ? WHERE id = ?').run(Number(resolved), id)
      return document(owner)
    },
    deleteDocumentNote(id: number) {
      documentNote(id)
      db.prepare('DELETE FROM document_notes WHERE id = ?').run(id)
    },
    deleteDocument(id: number) {
      document(id)
      db.prepare('DELETE FROM documents WHERE id = ?').run(id)
    },
    contextNotes() {
      return db.prepare('SELECT * FROM context_notes ORDER BY id').all() as unknown as ContextNote[]
    },
    addContextNote(projectId: string, body: string, actor: string) {
      return transaction(() => {
        project(projectId)
        const { count } = db.prepare('SELECT count(*) AS count FROM context_notes WHERE projectId = ?').get(projectId)!
        if (Number(count) >= contextNoteLimits.perProject)
          throw new StoreError(409, 'Dự án đã có 20 đề xuất đang chờ. Đợi chủ dự án xem bớt rồi đề xuất tiếp.')
        return db
          .prepare('INSERT INTO context_notes (projectId, actor, body, createdAt) VALUES (?, ?, ?, ?) RETURNING *')
          .get(projectId, actor, body, new Date().toISOString()) as unknown as ContextNote
      })
    },
    /** Adds a suggestion to the project's context and is done with it. */
    takeContextNote(id: number) {
      return transaction(() => {
        const note = contextNote(id)
        const context = addToContext(project(note.projectId).context, note.body)
        if (context.length > projectLimits.context)
          throw new StoreError(400, 'Bối cảnh tối đa 6.000 ký tự. Hãy rút gọn trước khi thêm đề xuất này.')
        db.prepare('UPDATE projects SET context = ? WHERE id = ?').run(context, note.projectId)
        db.prepare('DELETE FROM context_notes WHERE id = ?').run(id)
        return project(note.projectId)
      })
    },
    dropContextNote(id: number) {
      contextNote(id)
      db.prepare('DELETE FROM context_notes WHERE id = ?').run(id)
    },
    storage(): StorageReport {
      const folder = join(dirname(filename), 'backups')
      const inMemory = filename === ':memory:'
      const pages = db.prepare('SELECT page_count * page_size AS bytes FROM pragma_page_count, pragma_page_size').get()!
      return {
        database: inMemory
          ? Number(pages.bytes)
          : ['', '-wal', '-shm'].reduce((total, suffix) => total + fileSize(filename + suffix), 0),
        backups:
          inMemory || !statSync(folder, { throwIfNoEntry: false })?.isDirectory()
            ? 0
            : readdirSync(folder).reduce((total, name) => total + fileSize(join(folder, name)), 0),
        images: db
          .prepare('SELECT count(*) AS count, coalesce(sum(length(data)), 0) AS bytes FROM attachments')
          .get() as unknown as StorageReport['images'],
        projects: db
          .prepare(
            `SELECT p.id, count(t.id) AS tasks, coalesce(sum(t.status = 'done'), 0) AS done,
              coalesce(sum(${taskBytes}), 0) AS bytes
            FROM projects p LEFT JOIN tasks t ON t.projectId = p.id GROUP BY p.id ORDER BY bytes DESC, p.id`,
          )
          .all() as unknown as StorageReport['projects'],
        retentionDays: retentionDays(),
      }
    },
    setRetention(days: number | null) {
      if (days === null) db.prepare("DELETE FROM settings WHERE key = 'retentionDays'").run()
      else db.prepare("INSERT OR REPLACE INTO settings (key, value) VALUES ('retentionDays', ?)").run(String(days))
    },
    retentionDays,
    /** Finished tasks nobody changed or wrote on for `days` days. */
    finished(days: number, projectId?: string): Finished {
      return db
        .prepare(
          `SELECT count(*) AS tasks, coalesce(sum(${taskBytes}), 0) AS bytes FROM tasks t WHERE ${finishedWhere}`,
        )
        .get(...finishedValues(days, projectId)) as unknown as Finished
    },
    /** Deletes those tasks, and images no text shows any more, and gives the space back to the disk. */
    deleteFinished(days: number, projectId?: string): Finished {
      const deleted = transaction(() => {
        const found = this.finished(days, projectId)
        db.prepare(`DELETE FROM tasks AS t WHERE ${finishedWhere}`).run(...finishedValues(days, projectId))
        const shown = new Set(
          db
            .prepare(
              `SELECT description || char(10) || result || char(10) || verify AS text FROM tasks
              WHERE description || result || verify LIKE '%/api/attachments/%'
              UNION ALL SELECT body FROM task_events WHERE body LIKE '%/api/attachments/%'
              UNION ALL SELECT body FROM documents UNION ALL SELECT body FROM document_versions`,
            )
            .all()
            .flatMap((row) => attachmentIds(row.text as string)),
        )
        // One not saved with a task yet may still be in a form someone is filling in.
        for (const { id } of db
          .prepare('SELECT id FROM attachments WHERE taskId IS NOT NULL OR documentId IS NOT NULL')
          .all())
          if (!shown.has(id as string)) db.prepare('DELETE FROM attachments WHERE id = ?').run(id!)
        return found
      })
      try {
        db.exec('VACUUM; PRAGMA wal_checkpoint(TRUNCATE);')
      } catch {
        // Another program has the database open; the space is reused, only the file stays as large as it was.
      }
      return deleted
    },
    addAttachment: insertAttachment,
    attachment(id: string) {
      const row = db.prepare('SELECT type, data FROM attachments WHERE id = ?').get(id)
      if (!row) throw new StoreError(404, 'Không tìm thấy ảnh.')
      return { type: row.type as ImageType, data: Buffer.from(row.data as Uint8Array) }
    },
    setSteps(id: string, steps: TaskStep[]) {
      task(id)
      setSteps(id, steps)
      return task(id)
    },
    /** The Agent session working on a task, if one claimed it. */
    claim(id: string) {
      return db.prepare('SELECT sessionId, actor FROM task_claims WHERE taskId = ?').get(id) as
        { sessionId: string; actor: string } | undefined
    },
    releaseClaims(sessionId: string) {
      db.prepare('DELETE FROM task_claims WHERE sessionId = ?').run(sessionId)
    },
    /** Milestones, labels and tasks with their history, in the order the tasks were created. */
    exportProject(id: string) {
      const p = project(id)
      const history = db.prepare(
        'SELECT actor, kind, body, changes, createdAt, question, options FROM task_events WHERE taskId = ? ORDER BY id',
      )
      const images = db.prepare(
        `SELECT a.id, a.name, a.data FROM attachments a
        LEFT JOIN tasks t ON t.id = a.taskId LEFT JOIN documents d ON d.id = a.documentId
        WHERE coalesce(t.projectId, d.projectId) = ?`,
      )
      return {
        format: exportFormat,
        version: 1,
        exportedAt: new Date().toISOString(),
        project: {
          id: p.id,
          name: p.name,
          description: p.description,
          repoPath: p.repoPath,
          color: p.color,
          activeMilestone: p.activeMilestone,
          context: p.context,
        },
        milestones: milestones(id).map(({ name, dueDate, closed }) => ({ name, dueDate, closed })),
        labels: labels(id).map(({ name, color }) => ({ name, color })),
        tasks: db
          .prepare(taskSelect + ' WHERE t.projectId = ? ORDER BY t.rowid')
          .all(id)
          .map(asTask)
          .map(({ projectId: _project, version: _version, rank: _rank, ...t }) => ({
            ...t,
            events: history
              .all(t.id)
              .map(asEvent)
              .map(({ id: _id, taskId: _task, answerTo: _answer, ...event }) => event),
          })),
        documents: db
          .prepare(
            'SELECT title, body, taskId, actor, createdAt, updatedAt FROM documents WHERE projectId = ? ORDER BY id',
          )
          .all(id) as unknown as ProjectExport['documents'],
        attachments: images.all(id).map(({ id: imageId, name, data }) => ({
          id: imageId as string,
          name: name as string,
          data: Buffer.from(data as Uint8Array).toString('base64'),
        })),
      } satisfies ProjectExport
    },
    /**
     * Brings an export into a project without tasks. Milestones and labels it lacks are created; tasks get new ids
     * from 1 in file order and keep their times and history.
     */
    importProject(id: string, data: ProjectImport, actor: string): ImportSummary {
      return transaction(() => {
        project(id)
        if (db.prepare('SELECT 1 FROM tasks WHERE projectId = ?').get(id))
          throw new StoreError(409, `Dự án ${id} đã có công việc. Chỉ nhập được vào dự án chưa có công việc nào.`)
        const createdMilestones: string[] = []
        const createdLabels: string[] = []
        const hasMilestone = new Set(milestones(id).map((m) => nameKey(m.name)))
        const hasLabel = new Set(labels(id).map((l) => nameKey(l.name)))
        const ensureMilestone = (input: MilestoneInput) => {
          if (hasMilestone.has(nameKey(input.name))) return
          hasMilestone.add(nameKey(input.name))
          createdMilestones.push(insertMilestone(id, input).name)
        }
        const ensureLabel = (input: LabelInput) => {
          if (hasLabel.has(nameKey(input.name))) return
          hasLabel.add(nameKey(input.name))
          createdLabels.push(insertLabel(id, input).name)
        }
        // Names only used by tasks or as the active milestone are created too, with default settings.
        for (const m of data.milestones) ensureMilestone(m)
        for (const l of data.labels) ensureLabel(l)
        const loose = { dueDate: null, closed: false }
        if (data.project.activeMilestone) ensureMilestone({ name: data.project.activeMilestone, ...loose })
        for (const t of data.tasks) {
          if (t.milestone) ensureMilestone({ name: t.milestone, ...loose })
          for (const name of t.labels) ensureLabel({ name, color: defaultProjectColor })
        }
        if (data.project.context && !project(id).context)
          db.prepare('UPDATE projects SET context = ? WHERE id = ?').run(data.project.context, id)
        if (data.project.activeMilestone && !project(id).activeMilestone)
          db.prepare('UPDATE projects SET activeMilestoneId = ? WHERE id = ?').run(
            milestoneId(id, data.project.activeMilestone),
            id,
          )
        // The project has no tasks, so numbering can start over: the first task in the file becomes ID-1.
        db.prepare('UPDATE projects SET nextNumber = 1 WHERE id = ?').run(id)
        // Images get new ids, as the ones in the file may still be in use by the project they were exported from.
        const imageIds = new Map(
          data.attachments.map((image) => [
            image.id,
            insertAttachment(image.name, Buffer.from(image.data, 'base64')).id,
          ]),
        )
        const own = (text: string) =>
          attachmentIds(text).reduce((result, old) => result.replaceAll(old, imageIds.get(old) ?? old), text)
        const taskIds = new Map<string, string>()
        let events = 0
        for (const { createdAt, updatedAt, updatedBy, events: history, steps, id: oldId, ...t } of data.tasks) {
          const created = insertTask(
            id,
            { ...t, description: own(t.description), result: own(t.result), verify: own(t.verify) },
            actor,
            { createdAt, updatedAt, updatedBy, events: history.map((e) => ({ ...e, body: own(e.body) })) },
          )
          if (steps.length) setSteps(created.id, steps)
          if (oldId) taskIds.set(oldId, created.id)
          events += Math.max(history.length, 1)
        }
        for (const doc of data.documents) {
          const body = own(doc.body)
          const row = db
            .prepare(
              `INSERT INTO documents (projectId, taskId, title, titleKey, body, actor, createdAt, updatedAt, readAt)
              VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?) ON CONFLICT DO NOTHING RETURNING id`,
            )
            .get(
              id,
              taskIds.get(doc.taskId ?? '') ?? null,
              doc.title,
              nameKey(doc.title),
              body,
              doc.actor,
              doc.createdAt,
              doc.updatedAt,
              new Date().toISOString(),
            )
          if (row) linkToDocument(Number(row.id), body)
        }
        return { tasks: data.tasks.length, events, createdMilestones, createdLabels }
      })
    },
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
    /** Questions stay open until the owner writes on the task or the Agent hands it off anyway. */
    questions(): Omit<Question, 'waiting'>[] {
      const rows = db
        .prepare(
          `SELECT q.id, q.taskId, q.actor, q.body, q.options, q.createdAt FROM task_events q JOIN tasks t ON t.id = q.taskId
          WHERE q.question = 1 AND t.status IN ('todo', 'in_progress') AND NOT EXISTS (
            SELECT 1 FROM task_events e WHERE e.taskId = q.taskId AND e.id > q.id AND (
              (e.actor = ? AND e.body <> '' AND (e.answerTo IS NULL OR e.answerTo = q.id)) OR EXISTS (
                SELECT 1 FROM json_each(e.changes) c
                WHERE c.value ->> 'field' = 'status' AND c.value ->> 'to' IN ('review', 'done')
              )
            )
          )
          ORDER BY q.id`,
        )
        .all(ownerActor)
      return rows.map((row) => ({ ...row, options: JSON.parse(row.options as string) }) as unknown as Question)
    },
    /** Tasks the owner sent back, then tasks under way or in review that the owner wrote on after any Agent did. */
    followUps(): FollowUp[] {
      const open = new Set(tasks().flatMap((t) => (t.assignee === 'me' ? [] : [t.id])))
      const returned = this.returns().flatMap(({ taskId, actor, note, createdAt }): FollowUp[] =>
        actor === ownerActor ? [{ taskId, reason: 'returned', note, createdAt }] : [],
      )
      const rows = db
        .prepare(
          `SELECT e.taskId, 'feedback' AS reason, e.body AS note, e.createdAt
          FROM task_events e JOIN tasks t ON t.id = e.taskId
          WHERE t.status IN ('in_progress', 'review') AND e.actor = ? AND e.body <> '' AND e.id > (
            SELECT coalesce(max(id), 0) FROM task_events WHERE taskId = e.taskId AND actor <> ?
          )
          ORDER BY e.id`,
        )
        .all(ownerActor, ownerActor) as unknown as FollowUp[]
      const isReturned = new Set(returned.map((item) => item.taskId))
      const feedback = new Map(rows.filter((row) => !isReturned.has(row.taskId)).map((row) => [row.taskId, row]))
      return [...returned, ...feedback.values()].filter((item) => open.has(item.taskId))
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
    addComment(
      id: string,
      { body, question, options, answerTo }: { body: string; question: boolean; options: string[]; answerTo?: number },
      actor: string,
    ) {
      return transaction(() => {
        task(id)
        linkAttachments(id, body)
        // Only an Agent asks; the owner's comments are the answers.
        const extra = actor === ownerActor ? { answerTo } : { question, options: question ? options : [] }
        return insertEvent(id, actor, 'comment', body, [], undefined, extra)
      })
    },
    editProject(id: string, { activeMilestone, ...changes }: ProjectPatch) {
      return transaction(() => {
        const p = { ...project(id), ...changes }
        db.prepare('UPDATE projects SET name=?, description=?, repoPath=?, color=?, context=? WHERE id=?').run(
          p.name,
          p.description,
          p.repoPath,
          p.color,
          p.context,
          id,
        )
        if (activeMilestone !== undefined)
          db.prepare('UPDATE projects SET activeMilestoneId = ? WHERE id = ?').run(milestoneId(id, activeMilestone), id)
        return project(id)
      })
    },
    editTask(
      id: string,
      { expectedVersion, comment = '', placeBefore, ...changes }: TaskPatch,
      actor: string,
      sessionId?: string,
    ) {
      return transaction(() => {
        const current = task(id)
        if (expectedVersion !== undefined && current.version !== expectedVersion) {
          throw new StoreError(409, 'Công việc đã được cập nhật. Hãy đọc lại phiên bản mới trước khi lưu.')
        }
        // A task asked into a place goes there; one changing lane without a place goes to the top of the new lane.
        const lane = changes.status ?? current.status
        const rank =
          placeBefore !== undefined
            ? rankBefore(lane, placeBefore, id)
            : lane !== current.status
              ? topRank(lane)
              : undefined
        if (rank !== undefined) db.prepare('UPDATE tasks SET rank = ? WHERE id = ?').run(rank, id)
        // Moving a task within the board changes nothing about the task itself.
        if (!Object.keys(changes).length && !comment) return task(id)
        const nextMilestone =
          changes.milestone === undefined ? undefined : milestoneId(current.projectId, changes.milestone)
        const nextLabels = changes.labels === undefined ? undefined : labelIds(current.projectId, changes.labels)
        const t = { ...current, ...changes }
        // Names are stored as the milestone or label spells them, so "beta" sent for "Beta" is no change.
        if (nextMilestone !== undefined) t.milestone = nextMilestone === null ? null : milestone(nextMilestone).name
        if (nextLabels !== undefined) t.labels = nextLabels.map((labelId) => label(labelId).name).toSorted(byKey)
        const diff: TaskChange[] = taskFields
          .filter((field) => shown(t[field]) !== shown(current[field]))
          .map((field) =>
            longFields.has(field) ? { field } : { field, from: shown(current[field]), to: shown(t[field]) },
          )
        db.prepare(
          `UPDATE tasks SET title=?, description=?, result=?, verify=?, status=?, priority=?, assignee=?, dueDate=?,
          updatedAt=?, updatedBy=?, version=version+1 WHERE id=?`,
        ).run(
          t.title,
          t.description,
          t.result,
          t.verify,
          t.status,
          t.priority,
          t.assignee,
          t.dueDate,
          new Date().toISOString(),
          actor,
          id,
        )
        if (nextMilestone !== undefined)
          db.prepare('UPDATE tasks SET milestoneId = ? WHERE id = ?').run(nextMilestone, id)
        if (nextLabels !== undefined) setLabels(id, nextLabels)
        if (diff.length) insertEvent(id, actor, 'updated', comment, diff)
        else if (comment) insertEvent(id, actor, 'comment', comment)
        linkAttachments(id, t.description, t.result, t.verify, comment)
        const updated = task(id)
        updateClaim(updated, changes.status === 'in_progress', actor, sessionId)
        return updated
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
