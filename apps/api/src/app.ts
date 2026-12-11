import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import Fastify, { type FastifyRequest } from 'fastify'
import fastifyStatic from '@fastify/static'
import { ZodError } from 'zod'
import {
  activityQuery,
  actor,
  actorHeader,
  agentHeartbeat,
  agentHeartbeatSeconds,
  agentSessionId,
  createComment,
  createContextNote,
  createDocumentNote,
  createLabel,
  createMilestone,
  createProject,
  createTask,
  defaultActor,
  finishedQuery,
  imageLimits,
  imageTypes,
  ownerActor,
  logQuery,
  restoreDocument,
  saveDocument,
  projectExport,
  sessionHeader,
  type Status,
  taskQuery,
  updateDocumentNote,
  updateLabel,
  updateMilestone,
  updateProject,
  updateSteps,
  updateStorage,
  updateSystem,
  updateTask,
} from '@vibeboard/contracts'
import packageJson from '../package.json' with { type: 'json' }
import { createPresence } from './presence.ts'
import { openStore, StoreError } from './store.ts'
import { createSystem, type SystemOptions } from './system.ts'

interface Options {
  database?: string
  seedDemo?: boolean
  serveWeb?: boolean
  /** How long an Agent session stays listed without a heartbeat. */
  agentTtlMs?: number
  system?: SystemOptions
}

type ById = { Params: { id: string } }

/** A numeric id from the URL, or 404 like any id that names nothing. */
function numericId(id: string, what: string) {
  const value = Number(id)
  if (!Number.isInteger(value) || value < 1) throw new StoreError(404, `Không tìm thấy ${what}.`)
  return value
}
const loopback = new Set(['localhost', '127.0.0.1', '[::1]'])
const defaultDb = fileURLToPath(new URL('../../../data/vibeboard.sqlite', import.meta.url))
const webDist = fileURLToPath(new URL('../../web/dist/', import.meta.url))
const guide = new URL('../../../docs/agent-guide.md', import.meta.url)
// Agents run the MCP server from the repository, which stays put, not from the release the board may run from.
const mcpEntry = process.env.VIBEBOARD_HOME
  ? join(process.env.VIBEBOARD_HOME, 'packages/mcp/src/index.ts')
  : fileURLToPath(new URL('../../../packages/mcp/src/index.ts', import.meta.url))

function actorOf(request: FastifyRequest) {
  const value = request.headers[actorHeader]
  if (value === undefined) return defaultActor
  const parsed = actor.safeParse(Array.isArray(value) ? value[0] : value)
  if (!parsed.success) throw new StoreError(400, parsed.error.issues[0]!.message)
  return parsed.data
}

/** The Agent session behind a request, or undefined for the board and for Agents calling the API directly. */
function sessionOf(request: FastifyRequest) {
  const value = request.headers[sessionHeader]
  return value === undefined ? undefined : agentSessionId.parse(value)
}

export function buildApp({
  database = defaultDb,
  seedDemo = true,
  serveWeb = true,
  agentTtlMs = agentHeartbeatSeconds * 2500,
  system: systemOptions,
}: Options = {}) {
  const app = Fastify({ bodyLimit: 1024 * 1024 })
  const store = openStore(database, seedDemo)
  const presence = createPresence(agentTtlMs)
  const system = createSystem(systemOptions)

  /** The claim of a connected Agent session on a task, unless it is the one asking. */
  function heldElsewhere(id: string, request: FastifyRequest) {
    const claim = store.claim(id)
    return claim && claim.sessionId !== sessionOf(request) && presence.isLive(claim.sessionId) ? claim : undefined
  }

  /** Keeps a task that a connected Agent session is working on from being taken or moved by anyone but it or the owner. */
  function claimGuard(id: string, changes: { status?: Status; assignee?: string }, request: FastifyRequest) {
    if (changes.status === undefined && changes.assignee === undefined) return
    holderOnly(id, request)
  }
  function holderOnly(id: string, request: FastifyRequest) {
    if (actorOf(request) === ownerActor) return
    const claim = heldElsewhere(id, request)
    if (!claim) return
    const cwd = presence.list().find((session) => session.sessionId === claim.sessionId)?.cwd
    throw new StoreError(
      423,
      `${id} đang được ${claim.actor} làm trong một phiên khác${cwd ? ` ở ${cwd}` : ''}. Chọn việc khác, hoặc hỏi chủ dự án; chủ dự án chuyển task về Cần làm thì bạn nhận được.`,
    )
  }

  // When an Agent last said it stands by for an answer, by task. It says so every second; a few missed and it is gone.
  const standingBy = new Map<string, number>()
  function questions() {
    const cutoff = Date.now() - 5000
    return store
      .questions()
      .map((question) => ({ ...question, waiting: (standingBy.get(question.taskId) ?? 0) > cutoff }))
  }

  // Finished tasks the owner chose not to keep: cleared when the board starts, then a few times a day.
  function clearFinished() {
    const days = store.retentionDays()
    if (days === null || !store.finished(days).tasks) return
    const { tasks } = store.deleteFinished(days)
    system.log(`Đã tự xóa ${tasks} công việc xong hơn ${days} ngày.`)
  }
  clearFinished()
  const clearing = setInterval(
    () => {
      try {
        clearFinished()
      } catch (error) {
        system.log('Chưa dọn được công việc đã xong: ' + String(error), 'error')
      }
    },
    6 * 60 * 60 * 1000,
  )
  clearing.unref()
  function ownerOnly(request: FastifyRequest) {
    if (actorOf(request) !== ownerActor)
      throw new StoreError(403, 'Thao tác này chỉ dành cho chủ bảng, Agent không dùng được.')
  }
  function serviceOnly(request: FastifyRequest) {
    ownerOnly(request)
    if (!system.service)
      throw new StoreError(
        409,
        'Bảng đang chạy tay nên không tự khởi động lại hay cập nhật được. Chạy pnpm board install.',
      )
  }

  app.addHook('onClose', () => {
    clearInterval(clearing)
    system.close()
    store.close()
    system.log('Đã dừng.')
  })
  app.addHook('onRequest', async (request, reply) => {
    if (!loopback.has(request.hostname)) throw new StoreError(403, 'VibeBoard chỉ phục vụ trên máy cục bộ.')
    if (!request.url.startsWith('/api/')) return
    reply.header('Cache-Control', 'no-store')
    const origin = request.headers.origin
    if (origin && !loopback.has(URL.parse(origin)?.hostname ?? '')) {
      throw new StoreError(403, 'Nguồn yêu cầu không hợp lệ.')
    }
  })
  app.addHook('onListen', () => {
    system.log(`VibeBoard v${packageJson.version} đã chạy ở ${app.listeningOrigin}.`)
  })
  app.addHook('onResponse', async (request, reply) => {
    if (!request.url.startsWith('/api/')) return
    system.requests.total++
    if (reply.statusCode >= 500) system.requests.errors++
  })
  app.setErrorHandler((error: Error & { statusCode?: number }, request, reply) => {
    if (error instanceof ZodError) {
      const issues = error.issues.map(({ path, message }) => ({ field: path.join('.'), message }))
      return reply.code(400).send({ error: issues[0]?.message, issues })
    }
    const status = error.statusCode ?? 500
    if (status >= 500)
      system.log(`${request.method} ${request.url.split('?')[0]}: ${error.stack ?? error.message}`, 'error')
    return reply.code(status).send({ error: status >= 500 ? 'Không thể xử lý yêu cầu.' : error.message })
  })

  // Uploaded images arrive as they are, not as JSON.
  app.addContentTypeParser([...imageTypes], { parseAs: 'buffer' }, (_request, body, done) => done(null, body))

  app.get('/api/health', async () => ({
    status: 'ok',
    version: packageJson.version,
    commit: system.commit,
    service: system.service,
  }))
  app.get('/api/system', async () => system.report())
  app.get('/api/system/logs', async (request) => system.logs(logQuery.parse(request.query).source))
  app.patch('/api/system', async (request) => {
    serviceOnly(request)
    system.setAuto(updateSystem.parse(request.body).autoUpdate)
    return system.report()
  })
  app.post('/api/system/restart', async (request, reply) => {
    serviceOnly(request)
    system.restart()
    return reply.code(202).send({ ok: true })
  })
  app.post('/api/system/update', async (request, reply) => {
    serviceOnly(request)
    await system.update()
    return reply.code(202).send({ ok: true })
  })
  app.get('/api/guide', async (_request, reply) =>
    reply.type('text/plain; charset=utf-8').send(readFileSync(guide, 'utf8')),
  )
  app.get('/api/agent-setup', async (request) => ({
    apiUrl: 'http://127.0.0.1:' + request.socket.localPort,
    mcpCommand: ['node', mcpEntry],
  }))
  app.get('/api/workspace', async () => ({
    version: packageJson.version,
    projects: store.projects(),
    contextNotes: store.contextNotes(),
    documents: store.documents(),
    milestones: store.milestones(),
    labels: store.labels(),
    tasks: store.tasks(),
    agents: presence.list(),
    activity: store.recentEvents(20),
    handoffs: store.handoffs(),
    questions: questions(),
    returns: store.returns(),
  }))
  app.get('/api/agents', async () => presence.list())
  app.post('/api/agents/heartbeat', async (request) => {
    const beat = agentHeartbeat.parse(request.body)
    const known = presence.list().some((session) => session.sessionId === beat.sessionId)
    const session = presence.beat(beat, actorOf(request))
    if (!known) system.log(`${session.actor} kết nối${session.cwd ? ' từ ' + session.cwd : ''}.`)
    return session
  })
  app.delete<{ Params: { sessionId: string } }>('/api/agents/:sessionId', async (request, reply) => {
    presence.leave(request.params.sessionId)
    store.releaseClaims(request.params.sessionId)
    return reply.code(204).send()
  })
  app.get('/api/storage', async () => store.storage())
  app.patch('/api/storage', async (request) => {
    ownerOnly(request)
    store.setRetention(updateStorage.parse(request.body).retentionDays)
    clearFinished()
    return store.storage()
  })
  app.get('/api/storage/finished', async (request) => {
    const { days, projectId } = finishedQuery.parse(request.query)
    return store.finished(days, projectId)
  })
  app.delete('/api/storage/finished', async (request) => {
    ownerOnly(request)
    const { days, projectId } = finishedQuery.parse(request.query)
    return store.deleteFinished(days, projectId)
  })
  app.get('/api/follow-ups', async (request) =>
    store.followUps().filter((item) => !heldElsewhere(item.taskId, request)),
  )
  app.get('/api/events', async (request) => store.recentEvents(activityQuery.parse(request.query).limit))
  app.get('/api/projects', async () => store.projects())
  app.post('/api/projects', async (request, reply) =>
    reply.code(201).send(store.addProject(createProject.parse(request.body))),
  )
  app.get<ById>('/api/projects/:id', async (request) => store.project(request.params.id))
  app.patch<ById>('/api/projects/:id', async (request) => {
    const changes = updateProject.parse(request.body)
    if (changes.context !== undefined && actorOf(request) !== ownerActor)
      throw new StoreError(403, 'Chỉ chủ dự án sửa được bối cảnh. Agent gửi đề xuất tới /context-notes của dự án.')
    return store.editProject(request.params.id, changes)
  })
  app.post<ById>('/api/projects/:id/context-notes', async (request, reply) =>
    reply
      .code(201)
      .send(store.addContextNote(request.params.id, createContextNote.parse(request.body).body, actorOf(request))),
  )
  app.get<ById>('/api/projects/:id/documents', async (request) => store.documents(request.params.id))
  app.put<ById>('/api/projects/:id/documents', async (request) =>
    store.saveDocument(request.params.id, saveDocument.parse(request.body), actorOf(request)),
  )
  app.get<ById>('/api/documents/:id', async (request) => store.document(numericId(request.params.id, 'tài liệu')))
  app.post<ById>('/api/documents/:id/read', async (request, reply) => {
    ownerOnly(request)
    store.readDocument(numericId(request.params.id, 'tài liệu'))
    return reply.code(204).send()
  })
  app.post<ById>('/api/documents/:id/restore', async (request) => {
    ownerOnly(request)
    const { version } = restoreDocument.parse(request.body)
    return store.restoreDocument(numericId(request.params.id, 'tài liệu'), version, ownerActor)
  })
  app.get<{ Params: { id: string; version: string } }>('/api/documents/:id/versions/:version', async (request) => ({
    body: store.documentVersion(numericId(request.params.id, 'tài liệu'), numericId(request.params.version, 'bản')),
  }))
  app.post<ById>('/api/documents/:id/notes', async (request, reply) => {
    ownerOnly(request)
    const note = createDocumentNote.parse(request.body)
    return reply.code(201).send(store.addDocumentNote(numericId(request.params.id, 'tài liệu'), note))
  })
  app.patch<ById>('/api/document-notes/:id', async (request) =>
    store.resolveDocumentNote(numericId(request.params.id, 'góp ý'), updateDocumentNote.parse(request.body).resolved),
  )
  app.delete<ById>('/api/document-notes/:id', async (request, reply) => {
    ownerOnly(request)
    store.deleteDocumentNote(numericId(request.params.id, 'góp ý'))
    return reply.code(204).send()
  })
  app.delete<ById>('/api/documents/:id', async (request, reply) => {
    ownerOnly(request)
    store.deleteDocument(numericId(request.params.id, 'tài liệu'))
    return reply.code(204).send()
  })
  app.post<ById>('/api/context-notes/:id/take', async (request) => {
    ownerOnly(request)
    return store.takeContextNote(numericId(request.params.id, 'đề xuất'))
  })
  app.delete<ById>('/api/context-notes/:id', async (request, reply) => {
    ownerOnly(request)
    store.dropContextNote(numericId(request.params.id, 'đề xuất'))
    return reply.code(204).send()
  })
  app.delete<ById>('/api/projects/:id', async (request, reply) => {
    store.deleteProject(request.params.id)
    return reply.code(204).send()
  })
  app.get<ById>('/api/projects/:id/milestones', async (request) => store.milestones(request.params.id))
  app.post<ById>('/api/projects/:id/milestones', async (request, reply) =>
    reply.code(201).send(store.addMilestone(request.params.id, createMilestone.parse(request.body))),
  )
  app.patch<ById>('/api/milestones/:id', async (request) =>
    store.editMilestone(numericId(request.params.id, 'mốc'), updateMilestone.parse(request.body)),
  )
  app.delete<ById>('/api/milestones/:id', async (request, reply) => {
    store.deleteMilestone(numericId(request.params.id, 'mốc'))
    return reply.code(204).send()
  })
  app.get<ById>('/api/projects/:id/labels', async (request) => store.labels(request.params.id))
  app.post<ById>('/api/projects/:id/labels', async (request, reply) =>
    reply.code(201).send(store.addLabel(request.params.id, createLabel.parse(request.body))),
  )
  app.patch<ById>('/api/labels/:id', async (request) =>
    store.editLabel(numericId(request.params.id, 'nhãn'), updateLabel.parse(request.body)),
  )
  app.delete<ById>('/api/labels/:id', async (request, reply) => {
    store.deleteLabel(numericId(request.params.id, 'nhãn'))
    return reply.code(204).send()
  })
  app.get<ById>('/api/projects/:id/export', async (request, reply) => {
    const data = store.exportProject(request.params.id)
    const day = data.exportedAt.slice(0, 10)
    reply.header('content-disposition', `attachment; filename="vibeboard-${data.project.id}-${day}.json"`)
    return data
  })
  // Imports may mark tasks done and rewrite history times, so only the board owner may run them.
  app.post<ById>('/api/projects/:id/import', { bodyLimit: 256 * 1024 * 1024 }, async (request, reply) => {
    if (actorOf(request) !== ownerActor)
      throw new StoreError(403, 'Chỉ chủ bảng được nhập dữ liệu vào dự án. Agent không dùng được thao tác này.')
    store.project(request.params.id)
    return reply.code(201).send(store.importProject(request.params.id, projectExport.parse(request.body), ownerActor))
  })
  app.get<ById>('/api/projects/:id/tasks', async (request) => {
    store.project(request.params.id)
    return store.tasks({
      ...taskQuery.omit({ projectId: true }).parse(request.query),
      projectId: request.params.id,
    })
  })
  app.post<ById>('/api/projects/:id/tasks', async (request, reply) => {
    const input = createTask.parse(request.body)
    const actor = actorOf(request)
    // An Agent may finish a task, but not add one the owner never saw as work to do.
    if (input.status === 'done' && actor !== ownerActor)
      throw new StoreError(
        403,
        'Agent không tạo được công việc đã hoàn tất sẵn. Hãy tạo ở todo, in_progress hoặc review.',
      )
    return reply.code(201).send(store.addTask(request.params.id, input, actor, sessionOf(request)))
  })
  app.get('/api/tasks', async (request) => store.tasks(taskQuery.parse(request.query)))
  app.get<ById>('/api/tasks/:id', async (request) => store.task(request.params.id))
  app.patch<ById>('/api/tasks/:id', async (request) => {
    const changes = updateTask.parse(request.body)
    claimGuard(request.params.id, changes, request)
    return store.editTask(request.params.id, changes, actorOf(request), sessionOf(request))
  })
  app.post<ById>('/api/tasks/:id/wait', async (request) => {
    const { id } = store.task(request.params.id)
    const open = questions().filter((question) => question.taskId === id)
    if (open.length) standingBy.set(id, Date.now())
    else standingBy.delete(id)
    return { open: open.length }
  })
  app.put<ById>('/api/tasks/:id/steps', async (request) => {
    const { steps } = updateSteps.parse(request.body)
    holderOnly(request.params.id, request)
    return store.setSteps(request.params.id, steps)
  })
  app.get<ById>('/api/tasks/:id/events', async (request) => store.events(request.params.id))
  app.post<ById>('/api/tasks/:id/comments', async (request, reply) => {
    const comment = createComment.parse(request.body)
    return reply.code(201).send(store.addComment(request.params.id, comment, actorOf(request)))
  })
  app.delete<ById>('/api/tasks/:id', async (request, reply) => {
    store.deleteTask(request.params.id)
    return reply.code(204).send()
  })

  app.post<{ Querystring: { name?: string } }>(
    '/api/attachments',
    { bodyLimit: imageLimits.bytes },
    async (request, reply) => {
      if (!Buffer.isBuffer(request.body)) throw new StoreError(415, 'Gửi ảnh PNG, JPEG, WebP hoặc GIF.')
      return reply.code(201).send(store.addAttachment(String(request.query.name ?? ''), request.body))
    },
  )
  app.get<ById>('/api/attachments/:id', async (request, reply) => {
    const { type, data } = store.attachment(request.params.id)
    return reply
      .type(type)
      .headers({
        // An image never changes under its id.
        'Cache-Control': 'private, max-age=31536000, immutable',
        'X-Content-Type-Options': 'nosniff',
        'Content-Security-Policy': "default-src 'none'; sandbox",
      })
      .send(data)
  })

  if (serveWeb && existsSync(webDist)) app.register(fastifyStatic, { root: webDist })
  return app
}
