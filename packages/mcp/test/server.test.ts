import { strict as assert } from 'node:assert'
import { randomUUID } from 'node:crypto'
import { mkdtemp, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { after, before, test } from 'node:test'
import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js'
import { buildApp } from '../../../apps/api/src/app.ts'
import { attachmentIds, imageMarkdown } from '@vibeboard/contracts'
import { createClient } from '../src/client.ts'
import { startPresence } from '../src/presence.ts'
import { createServer } from '../src/server.ts'
import packageJson from '../package.json' with { type: 'json' }

const app = buildApp({ database: ':memory:', seedDemo: false, serveWeb: false })
let baseUrl: string

before(async () => {
  baseUrl = await app.listen({ host: '127.0.0.1', port: 0 })
})
after(() => app.close())

async function connect(actor = 'claude', url = baseUrl, sessionId?: string) {
  const [clientSide, serverSide] = InMemoryTransport.createLinkedPair()
  await createServer({ baseUrl: url, actor, sessionId }).connect(serverSide)
  const client = new Client({ name: 'test', version: '1.0.0' })
  await client.connect(clientSide)
  const call = async (name: string, args: Record<string, unknown> = {}) => {
    const result = (await client.callTool({ name, arguments: args })) as {
      isError?: boolean
      content: { type: string; text: string }[]
    }
    const text = result.content[0]!.text
    return { error: !!result.isError, text, json: () => JSON.parse(text.slice(text.search(/[[{]/))) }
  }
  return { client, call }
}

const owner = (method: string, url: string, payload?: object) =>
  app.inject({ method: method as 'PATCH', url, payload, headers: { 'x-actor': 'me' } })

test('an Agent finds its project, takes the next task, reads feedback and hands it off', async (t) => {
  const { client, call } = await connect()
  t.after(() => client.close())
  assert.match(client.getInstructions() ?? '', /claim_task/)
  assert.equal(client.getServerVersion()?.version, packageJson.version)
  const names = (await client.listTools()).tools.map((tool) => tool.name).toSorted()
  assert.deepEqual(names, [
    'add_comment',
    'claim_task',
    'create_project',
    'create_task',
    'get_task',
    'hand_off',
    'list_documents',
    'list_labels',
    'list_milestones',
    'list_projects',
    'list_tasks',
    'next_task',
    'project_context',
    'read_document',
    'save_document',
    'suggest_context',
    'update_steps',
    'update_task',
    'wait_for_answer',
  ])

  await owner('POST', '/api/projects', { id: 'WEB', name: 'Web', repoPath: '/work/web' })
  await owner('POST', '/api/projects', { id: 'OPS', name: 'Ops', repoPath: '/work/web-ops' })
  const found = (await call('list_projects', { path: '/work/web/src/app' })).json()
  assert.deepEqual(
    found.map((p: { id: string }) => p.id),
    ['WEB'],
  )
  assert.match((await call('list_projects', { path: '/elsewhere' })).text, /^Không dự án nào/)

  await owner('POST', '/api/projects/WEB/tasks', { title: 'Low', priority: 'low' })
  await owner('POST', '/api/projects/WEB/tasks', { title: 'Mine', priority: 'high', assignee: 'me' })
  await owner('POST', '/api/projects/WEB/tasks', { title: 'Urgent', priority: 'high', description: 'Fix login' })
  const next = (await call('next_task', { projectId: 'web' })).json()
  assert.equal(next.next.task.id, 'WEB-3')
  assert.deepEqual(
    next.alsoWaiting.map((x: { id: string }) => x.id),
    ['WEB-1'],
  )

  const claimed = (await call('claim_task', { id: 'WEB-3', comment: 'Bắt đầu' })).json()
  assert.equal(claimed.task.status, 'in_progress')
  assert.equal(claimed.task.updatedBy, 'claude')
  assert.equal(claimed.events.at(-1).body, 'Bắt đầu')

  const handed = await call('hand_off', {
    id: 'WEB-3',
    result: 'Đã sửa, chạy pnpm test',
    verify: 'Mở trang đăng nhập › bỏ trống email › thấy thông báo lỗi',
  })
  assert.equal(
    (await call('get_task', { id: 'WEB-3' })).json().task.verify,
    'Mở trang đăng nhập › bỏ trống email › thấy thông báo lỗi',
  )
  assert.match(handed.text, /review/)

  await owner('PATCH', '/api/tasks/WEB-3', { status: 'in_progress', comment: 'Thiếu kiểm thử' })
  const reopened = (await call('get_task', { id: 'WEB-3' })).json()
  assert.equal(reopened.events.at(-1).body, 'Thiếu kiểm thử')
  assert.equal(reopened.events.at(-1).actor, 'me')

  const review = (await call('list_tasks', { projectId: 'WEB', status: 'in_progress' })).json()
  assert.deepEqual(Object.keys(review[0]).includes('description'), false)
  assert.equal((await call('add_comment', { id: 'WEB-3', body: 'Đang thêm kiểm thử' })).json().actor, 'claude')
})

test('a stale version is reported with the latest task instead of overwriting it', async (t) => {
  const { client, call } = await connect('codex')
  t.after(() => client.close())
  await owner('POST', '/api/projects', { id: 'RACE', name: 'Race' })
  const created = (await call('create_task', { projectId: 'RACE', title: 'Draft', assignee: 'agent' })).json()
  assert.equal(created.updatedBy, 'codex')
  await owner('PATCH', '/api/tasks/RACE-1', { title: 'Edited by owner' })
  const stale = await call('update_task', { id: 'RACE-1', expectedVersion: created.version, title: 'Mine' })
  assert.equal(stale.error, true)
  assert.match(stale.text, /vừa được người khác cập nhật/)
  assert.equal(stale.json().task.title, 'Edited by owner')
  assert.equal((await call('create_task', { projectId: 'RACE', title: 'x', status: 'done' })).error, true)
  assert.match((await call('get_task', { id: 'RACE-9' })).text, /Không tìm thấy/)
})

test('a board that is not running gives the Agent a clear next step', async (t) => {
  const { client, call } = await connect('claude', 'http://127.0.0.1:9')
  t.after(() => client.close())
  const result = await call('list_projects')
  assert.equal(result.error, true)
  assert.match(result.text, /pnpm dev/)
})

test('an open Agent session shows up on the board and leaves when it stops', async () => {
  const presence = startPresence(createClient({ baseUrl, actor: 'codex' }), {
    sessionId: randomUUID(),
    cwd: '/work/api',
    clientName: () => 'codex-cli',
  })
  assert.equal(await presence.beat(), true)
  const listed = (await app.inject('/api/agents')).json()
  assert.deepEqual(
    listed.map((s: { actor: string; client: string; cwd: string }) => [s.actor, s.client, s.cwd]),
    [['codex', 'codex-cli', '/work/api']],
  )
  await presence.stop()
  assert.deepEqual((await app.inject('/api/agents')).json(), [])
  const offline = startPresence(createClient({ baseUrl: 'http://127.0.0.1:9', actor: 'codex' }), {
    sessionId: randomUUID(),
    cwd: '',
    clientName: () => '',
  })
  assert.equal(await offline.beat(), false)
  await offline.stop()
})

test('milestones, labels, due dates and verify through MCP', async (t) => {
  const { client, call } = await connect('codex')
  t.after(() => client.close())
  await owner('POST', '/api/projects', { id: 'PLN', name: 'Kế hoạch', repoPath: '/work/plan' })
  for (const name of ['1.0', '1.1', 'Cũ']) await owner('POST', '/api/projects/PLN/milestones', { name })
  const old = (await app.inject('/api/projects/PLN/milestones')).json()[2]
  await owner('PATCH', `/api/milestones/${old.id}`, { closed: true })
  await owner('PATCH', '/api/projects/PLN', { activeMilestone: '1.1' })
  for (const name of ['ui', 'bug']) await owner('POST', '/api/projects/PLN/labels', { name, color: 'rose' })

  const [project] = (await call('list_projects', { path: '/work/plan' })).json()
  assert.equal(project.activeMilestone, '1.1')
  assert.deepEqual(project.openMilestones, [
    { name: '1.0', dueDate: null },
    { name: '1.1', dueDate: null },
  ])
  assert.deepEqual(project.labels, ['bug', 'ui'])
  assert.deepEqual(
    (await call('list_milestones', { projectId: 'PLN' }))
      .json()
      .map((m: { name: string; active: boolean; closed: boolean }) => [m.name, m.active, m.closed]),
    [
      ['1.0', false, false],
      ['1.1', true, false],
      ['Cũ', false, true],
    ],
  )
  assert.deepEqual((await call('list_labels', { projectId: 'PLN' })).json(), [
    { name: 'bug', color: 'rose' },
    { name: 'ui', color: 'rose' },
  ])

  // An unknown label is refused with the valid ones listed; nothing is created.
  const unknown = await call('create_task', { projectId: 'PLN', title: 'Sai nhãn', labels: ['gấp'] })
  assert.ok(unknown.error)
  assert.match(unknown.text, /không có nhãn "gấp"\. Nhãn hợp lệ: bug, ui\./)

  const urgent = { projectId: 'PLN', priority: 'high' }
  await call('create_task', { ...urgent, title: 'Cao, không mốc', dueDate: '2026-12-11' })
  await call('create_task', {
    projectId: 'PLN',
    title: 'Mốc đang làm, hạn muộn',
    milestone: '1.1',
    dueDate: '2027-01-30',
  })
  await call('create_task', {
    projectId: 'PLN',
    title: 'Mốc đang làm, hạn sớm',
    milestone: '1.1',
    dueDate: '2026-12-20',
  })
  const created = (
    await call('create_task', {
      ...urgent,
      title: 'Có đủ',
      milestone: '1.0',
      labels: ['UI', 'bug'],
      dueDate: '2026-12-24',
      verify: 'Mở bảng › thấy nhãn',
    })
  ).json()
  assert.deepEqual(
    [created.milestone, created.labels, created.dueDate, created.verify],
    ['1.0', ['bug', 'ui'], '2026-12-24', 'Mở bảng › thấy nhãn'],
  )

  // The active milestone first, then priority, then the earliest due date.
  const next = (await call('next_task', { projectId: 'PLN' })).json()
  assert.equal(next.next.task.title, 'Mốc đang làm, hạn sớm')
  assert.deepEqual(
    next.alsoWaiting.map((task: { title: string }) => task.title),
    ['Mốc đang làm, hạn muộn', 'Cao, không mốc', 'Có đủ'],
  )

  const updated = (
    await call('update_task', { id: created.id, milestone: null, labels: [], dueDate: null, verify: '' })
  ).json()
  assert.deepEqual([updated.milestone, updated.labels, updated.dueDate], [null, [], null])
  await call('update_task', { id: 'PLN-1', labels: ['ui'] })

  const titles = async (args: object) =>
    (await call('list_tasks', { projectId: 'PLN', ...args }))
      .json()
      .map((task: { id: string }) => task.id)
      .toSorted()
  assert.deepEqual(await titles({ milestone: '1.1' }), ['PLN-2', 'PLN-3'])
  assert.deepEqual(await titles({ milestone: 'none' }), ['PLN-1', 'PLN-4'])
  assert.deepEqual(await titles({ label: ['ui', 'bug'] }), ['PLN-1'])
  assert.deepEqual(await titles({ dueBefore: '2026-12-20' }), ['PLN-1', 'PLN-3'])
  assert.deepEqual(await titles({ q: 'moc dang lam' }), ['PLN-2', 'PLN-3'])
  assert.ok((await call('list_tasks', { dueBefore: '20/12/2026' })).error)
})

test('work is not handed off over owner feedback the session has not read', async (t) => {
  const { client, call } = await connect()
  t.after(() => client.close())
  await owner('POST', '/api/projects', { id: 'FB', name: 'Góp ý' })
  await owner('POST', '/api/projects/FB/tasks', { title: 'Nút lưu' })
  await call('claim_task', { id: 'FB-1' })
  const status = async () => (await app.inject('/api/tasks/FB-1')).json().status
  const comment = (body: string) => owner('POST', '/api/tasks/FB-1/comments', { body })

  // A comment made meanwhile is mentioned by the next write and stops the hand-off, however often it is tried.
  await comment('Đổi sang màu xanh')
  const noted = await call('add_comment', { id: 'FB-1', body: 'Sắp xong' })
  assert.equal(noted.error, false)
  assert.match(noted.text, /góp ý mới[^]*Đổi sang màu xanh/)
  assert.match((await call('update_task', { id: 'FB-1', priority: 'low' })).text, /Đổi sang màu xanh/)
  for (let i = 0; i < 2; i++) {
    const refused = await call('hand_off', { id: 'FB-1', result: 'Xong' })
    assert.equal(refused.error, true)
    assert.match(refused.text, /Đổi sang màu xanh[^]*get_task/)
  }
  // Moving it to review by hand is no way around.
  assert.equal((await call('update_task', { id: 'FB-1', status: 'review' })).error, true)
  assert.equal(await status(), 'in_progress')

  // An edited request counts too.
  await call('get_task', { id: 'FB-1' })
  await owner('PATCH', '/api/tasks/FB-1', { description: 'Cả nút hủy' })
  assert.match((await call('hand_off', { id: 'FB-1', result: 'Xong' })).text, /đã sửa mô tả/)

  // Once read, it goes through, and the Agent's own comments never hold it up.
  await call('get_task', { id: 'FB-1' })
  await call('add_comment', { id: 'FB-1', body: 'Đã đọc' })
  assert.equal((await call('hand_off', { id: 'FB-1', result: 'Xong' })).error, false)
  assert.equal(await status(), 'review')

  // Another session has read nothing yet.
  const other = await connect()
  t.after(() => other.client.close())
  assert.equal((await other.call('hand_off', { id: 'FB-1', result: 'Xong' })).error, true)
})

test('a task one Agent session is working on cannot be taken by another', async (t) => {
  const ttl = 400
  const board = buildApp({ database: ':memory:', seedDemo: false, serveWeb: false, agentTtlMs: ttl })
  const url = await board.listen({ host: '127.0.0.1', port: 0 })
  t.after(() => board.close())
  const me = (method: string, path: string, payload?: object) =>
    board.inject({ method: method as 'PATCH', url: path, payload, headers: { 'x-actor': 'me' } })
  async function open(actor: string) {
    const sessionId = randomUUID()
    const agent = await connect(actor, url, sessionId)
    const presence = startPresence(createClient({ baseUrl: url, actor, sessionId }), {
      sessionId,
      cwd: '/work/' + actor,
      clientName: () => actor,
      interval: 50,
    })
    await presence.beat()
    t.after(async () => {
      await presence.stop()
      await agent.client.close()
    })
    return { ...agent, presence }
  }
  await me('POST', '/api/projects', { id: 'LCK', name: 'Khóa' })
  for (const title of ['Một', 'Hai', 'Ba']) await me('POST', '/api/projects/LCK/tasks', { title })
  const claude = await open('claude')
  const codex = await open('codex')
  const sibling = await open('claude')

  // Neither another Agent nor another session of the same one may take or move it; the holder may go on.
  assert.equal((await claude.call('claim_task', { id: 'LCK-1' })).error, false)
  for (const other of [codex, sibling]) {
    const refused = await other.call('claim_task', { id: 'LCK-1' })
    assert.equal(refused.error, true)
    assert.match(refused.text, /LCK-1 đang được claude làm trong một phiên khác ở \/work\/claude/)
    assert.equal((await other.call('update_task', { id: 'LCK-1', status: 'todo' })).error, true)
    await other.call('get_task', { id: 'LCK-1' })
    assert.equal((await other.call('hand_off', { id: 'LCK-1', result: 'Xong' })).error, true)
  }
  // Nor an Agent that calls the API without a session.
  const direct = { status: 'in_progress', assignee: 'agent' }
  const bare = { method: 'PATCH', url: '/api/tasks/LCK-1', payload: direct, headers: { 'x-actor': 'cursor' } } as const
  assert.equal((await board.inject(bare)).statusCode, 423)
  assert.equal((await codex.call('add_comment', { id: 'LCK-1', body: 'Chờ bạn' })).error, false)
  assert.equal((await claude.call('claim_task', { id: 'LCK-1' })).error, false)
  assert.equal((await claude.call('hand_off', { id: 'LCK-1', result: 'Xong' })).error, false)

  // Handed off and then returned, it is anyone's to pick up.
  await me('PATCH', '/api/tasks/LCK-1', { status: 'in_progress', comment: 'Sửa thêm' })
  assert.equal((await codex.call('claim_task', { id: 'LCK-1' })).error, false)

  // The owner moves a task freely, and putting it back in the queue frees it.
  await claude.call('claim_task', { id: 'LCK-2' })
  assert.equal((await me('PATCH', '/api/tasks/LCK-2', { status: 'todo' })).statusCode, 200)
  assert.equal((await codex.call('claim_task', { id: 'LCK-2' })).error, false)

  // A session that closes lets go at once.
  await codex.presence.stop()
  assert.equal((await claude.call('claim_task', { id: 'LCK-2' })).error, false)

  // One that vanishes lets go after it stops reporting. (Beyond the start of the board, which gives everyone time.)
  const gone = await connect('gone', url, randomUUID())
  t.after(() => gone.client.close())
  await gone.call('claim_task', { id: 'LCK-3' })
  await new Promise((done) => setTimeout(done, ttl + 100))
  assert.equal((await claude.call('claim_task', { id: 'LCK-3' })).error, false)
})

test('next_task puts returned work and fresh feedback before the queue', async (t) => {
  const { client, call } = await connect('claude', baseUrl, randomUUID())
  t.after(() => client.close())
  await owner('POST', '/api/projects', { id: 'NXT', name: 'Tiếp theo' })
  for (const title of ['Trong hàng', 'Bình luận', 'Trả lại', 'Của tôi'])
    await owner('POST', '/api/projects/NXT/tasks', { title, priority: title === 'Trong hàng' ? 'high' : 'low' })
  for (const id of ['NXT-2', 'NXT-3', 'NXT-4']) {
    await call('claim_task', { id })
    await call('hand_off', { id, result: 'Xong' })
  }
  const next = async () => (await call('next_task', { projectId: 'NXT' })).json()
  // Work merely waiting for approval is not offered.
  assert.equal((await next()).next.task.id, 'NXT-1')

  await owner('POST', '/api/tasks/NXT-2/comments', { body: 'Chữ nhỏ quá' })
  await owner('PATCH', '/api/tasks/NXT-3', { status: 'in_progress', comment: 'Sai màu' })
  await owner('PATCH', '/api/tasks/NXT-4', { status: 'in_progress', assignee: 'me', comment: 'Để tôi' })
  const offered = await next()
  assert.equal(offered.next.task.id, 'NXT-3')
  assert.match(offered.reason, /trả lại/)
  assert.equal(offered.next.events.at(-1).body, 'Sai màu')
  assert.deepEqual(
    offered.alsoWaiting.map((x: { id: string; reason?: string }) => [x.id, !!x.reason]),
    [
      ['NXT-2', true],
      ['NXT-1', false],
    ],
  )

  // An Agent's reply settles feedback, and work another session took up is left to it.
  await call('add_comment', { id: 'NXT-2', body: 'Đã tăng cỡ chữ' })
  await call('claim_task', { id: 'NXT-3' })
  assert.equal((await next()).next.task.id, 'NXT-3')
  const other = await connect('codex', baseUrl, randomUUID())
  t.after(() => other.client.close())
  assert.equal((await other.call('next_task', { projectId: 'NXT' })).json().next.task.id, 'NXT-1')
})

test('an Agent asks the owner a question that stays open until it is answered', async (t) => {
  const { client, call } = await connect()
  t.after(() => client.close())
  await owner('POST', '/api/projects', { id: 'ASK', name: 'Hỏi' })
  for (const title of ['Một', 'Hai']) await owner('POST', '/api/projects/ASK/tasks', { title })
  const open = async () =>
    (await app.inject('/api/workspace'))
      .json()
      .questions.filter((q: { taskId: string }) => q.taskId.startsWith('ASK'))
      .map((q: { taskId: string; actor: string; body: string }) => [q.taskId, q.actor, q.body])
  for (const id of ['ASK-1', 'ASK-2']) await call('claim_task', { id })
  await call('add_comment', { id: 'ASK-1', body: 'Ghi chú thôi' })
  assert.deepEqual(await open(), [])

  const asked = await call('add_comment', { id: 'ASK-1', body: 'Màu gì?', question: true })
  assert.match(asked.text, /header/)
  assert.equal(asked.json().question, true)
  await call('add_comment', { id: 'ASK-1', body: 'Cỡ nào?', question: true })
  await call('add_comment', { id: 'ASK-2', body: 'Hạn khi nào?', question: true })
  assert.deepEqual(await open(), [
    ['ASK-1', 'claude', 'Màu gì?'],
    ['ASK-1', 'claude', 'Cỡ nào?'],
    ['ASK-2', 'claude', 'Hạn khi nào?'],
  ])
  // Other edits by the owner are no answer; a comment is, and the owner never asks.
  await owner('PATCH', '/api/tasks/ASK-1', { priority: 'high' })
  assert.equal((await open()).length, 3)
  // An answer to one question leaves the others open; a plain comment answers them all.
  const offered = await call('add_comment', { id: 'ASK-1', body: 'Bo góc?', options: ['Có', 'Không'] })
  assert.deepEqual([offered.json().question, offered.json().options], [true, ['Có', 'Không']])
  await owner('POST', '/api/tasks/ASK-1/comments', { body: 'Có', answerTo: offered.json().id })
  assert.equal((await open()).length, 3)
  assert.equal((await call('add_comment', { id: 'ASK-1', body: 'Một?', options: ['Một'] })).error, true)
  await owner('POST', '/api/tasks/ASK-1/comments', { body: 'Xanh, cỡ vừa', question: true })
  assert.deepEqual(
    (await open()).map((q: string[]) => q[0]),
    ['ASK-2'],
  )
  assert.equal((await call('get_task', { id: 'ASK-1' })).json().events.at(-1).body, 'Xanh, cỡ vừa')

  // A hand-off settles it for good, also when the task comes back.
  await call('hand_off', { id: 'ASK-2', result: 'Xong' })
  await owner('PATCH', '/api/tasks/ASK-2', { status: 'in_progress' })
  assert.deepEqual(await open(), [])
})

test('images travel with a task: uploaded, read by an Agent, exported, imported and deleted with it', async (t) => {
  const { client, call } = await connect()
  t.after(() => client.close())
  const png = Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
    'base64',
  )
  const upload = (payload: Buffer, type = 'image/png') =>
    app.inject({ method: 'POST', url: '/api/attachments?name=loi%5D.png', payload, headers: { 'content-type': type } })
  assert.equal((await upload(Buffer.from('<svg onload=alert(1)>'))).statusCode, 400)
  assert.equal((await upload(png, 'image/svg+xml')).statusCode, 415)
  const image = (await upload(png)).json()
  const served = await app.inject('/api/attachments/' + image.id)
  assert.equal(served.headers['content-type'], 'image/png')
  assert.equal(served.headers['x-content-type-options'], 'nosniff')
  assert.deepEqual(served.rawPayload, png)

  await owner('POST', '/api/projects', { id: 'IMG', name: 'Ảnh' })
  await owner('POST', '/api/projects/IMG/tasks', {
    title: 'Lỗi hiển thị',
    description: 'Bị lệch ' + imageMarkdown(image),
  })
  type Content = { type: string; data?: string; mimeType?: string }[]
  const read = async (name: string) =>
    ((await client.callTool({ name, arguments: { id: 'IMG-1' } })).content as Content).filter((c) => c.type === 'image')
  assert.deepEqual(await read('get_task'), [{ type: 'image', data: png.toString('base64'), mimeType: 'image/png' }])
  assert.equal((await read('claim_task')).length, 1)

  // The Agent attaches files from the machine it runs on; anything but an image is refused and nothing is sent.
  const folder = await mkdtemp(join(tmpdir(), 'vibeboard-'))
  const file = join(folder, 'sau-khi-sua.png')
  await writeFile(file, png)
  await writeFile(join(folder, 'secret.txt'), 'x')
  for (const bad of [join(folder, 'secret.txt'), join(folder, 'missing.png')])
    assert.equal((await call('add_comment', { id: 'IMG-1', body: 'Đây', images: [bad] })).error, true)
  assert.equal((await call('add_comment', { id: 'IMG-1', body: 'Đang sửa', images: [file] })).error, false)
  assert.equal((await call('hand_off', { id: 'IMG-1', result: 'Đã căn lại', images: [file] })).error, false)
  assert.match((await app.inject('/api/tasks/IMG-1')).json().result, /^Đã căn lại\n\n!\[sau-khi-sua\.png\]/)
  assert.equal((await read('get_task')).length, 3)

  const exported = (await app.inject('/api/projects/IMG/export')).json()
  assert.equal(exported.attachments.length, 3)
  await owner('POST', '/api/projects', { id: 'CPY', name: 'Bản sao' })
  assert.equal((await owner('POST', '/api/projects/CPY/import', exported)).statusCode, 201)
  // Deleting a task takes its images; the copy has its own.
  await owner('DELETE', '/api/tasks/IMG-1')
  assert.equal((await app.inject('/api/attachments/' + image.id)).statusCode, 404)
  const copy = (await app.inject('/api/tasks/CPY-1')).json()
  const [copied] = attachmentIds(copy.description)
  assert.notEqual(copied, image.id)
  assert.equal((await app.inject('/api/attachments/' + copied)).statusCode, 200)
})

test('an Agent stands by for the answer to its question and gets it', async (t) => {
  const { client, call } = await connect()
  t.after(() => client.close())
  await owner('POST', '/api/projects', { id: 'WAIT', name: 'Chờ' })
  await owner('POST', '/api/projects/WAIT/tasks', { title: 'Màu nút' })
  await call('claim_task', { id: 'WAIT-1' })
  // Nothing to wait for.
  assert.match((await call('wait_for_answer', { id: 'WAIT-1' })).text, /không còn câu hỏi/)
  const waiting = async () =>
    (await app.inject('/api/workspace')).json().questions.find((q: { taskId: string }) => q.taskId === 'WAIT-1')
      ?.waiting
  await call('add_comment', { id: 'WAIT-1', body: 'Màu gì?', options: ['Xanh', 'Đỏ'] })
  assert.equal(await waiting(), false)
  // Time runs out without an answer: the Agent is told to go on waiting.
  const late = await call('wait_for_answer', { id: 'WAIT-1', seconds: 1 })
  assert.equal(late.error, false)
  assert.match(late.text, /chưa trả lời/)

  const answer = call('wait_for_answer', { id: 'WAIT-1', seconds: 30 })
  while (!(await waiting())) await new Promise((done) => setTimeout(done, 50))
  await owner('POST', '/api/tasks/WAIT-1/comments', { body: 'Đỏ', answerTo: await question() })
  async function question() {
    const { questions } = (await app.inject('/api/workspace')).json()
    return questions.find((q: { taskId: string }) => q.taskId === 'WAIT-1').id as number
  }
  const got = await answer
  assert.equal(got.error, false)
  assert.match(got.text, /Chủ dự án đã viết trên WAIT-1:\n.*Đỏ/)
  // The answer counts as read, so the work can be handed off.
  assert.equal((await call('hand_off', { id: 'WAIT-1', result: 'Xong' })).error, false)
  assert.equal((await call('wait_for_answer', { id: 'WAIT-9' })).error, true)
})

test('an Agent splits a task into steps and ticks them off without touching its version or history', async (t) => {
  const { client, call } = await connect('claude', baseUrl, randomUUID())
  t.after(() => client.close())
  await owner('POST', '/api/projects', { id: 'STP', name: 'Các bước' })
  await owner('POST', '/api/projects/STP/tasks', { title: 'Việc lớn' })
  await call('claim_task', { id: 'STP-1' })
  const read = async () => (await call('get_task', { id: 'STP-1' })).json()
  const before = await read()
  assert.deepEqual(before.task.steps, [])
  const steps = (done: number) => ['Đọc code', 'Sửa', 'Kiểm tra'].map((title, i) => ({ title, done: i < done }))
  assert.match((await call('update_steps', { id: 'STP-1', steps: steps(0) })).text, /xong 0\/3 bước.*Đọc code/)
  assert.match((await call('update_steps', { id: 'STP-1', steps: steps(2) })).text, /xong 2\/3 bước.*Kiểm tra/)
  const after = await read()
  assert.deepEqual(after.task.steps, steps(2))
  assert.equal(after.task.version, before.task.version)
  assert.equal(after.events.length, before.events.length)
  const tooMany = Array.from({ length: 21 }, () => ({ title: 'x' }))
  assert.equal((await call('update_steps', { id: 'STP-1', steps: tooMany })).error, true)

  // Only the session working on the task keeps its steps.
  const presence = await app.inject({
    method: 'POST',
    url: '/api/agents/heartbeat',
    payload: { sessionId: randomUUID(), client: '', cwd: '' },
  })
  assert.equal(presence.statusCode, 200)
  const other = await connect('codex', baseUrl, randomUUID())
  t.after(() => other.client.close())
  assert.equal((await other.call('update_steps', { id: 'STP-1', steps: steps(3) })).error, true)

  // They travel with an export, and a hand-off mentions what is left.
  const file = (await app.inject('/api/projects/STP/export')).json()
  await owner('POST', '/api/projects', { id: 'STC', name: 'Bản sao' })
  assert.equal((await owner('POST', '/api/projects/STC/import', file)).statusCode, 201)
  assert.deepEqual((await app.inject('/api/tasks/STC-1')).json().steps, steps(2))
  assert.match((await call('hand_off', { id: 'STP-1', result: 'Xong' })).text, /Còn 1 bước chưa đánh dấu xong/)
})

test('an Agent may finish a task, but not over unread feedback or while another session holds it', async (t) => {
  const { client, call } = await connect('claude', baseUrl, randomUUID())
  t.after(() => client.close())
  await owner('POST', '/api/projects', { id: 'FIN', name: 'Hoàn tất' })
  await owner('POST', '/api/projects/FIN/tasks', { title: 'Sửa lỗi' })
  const status = async () => (await app.inject('/api/tasks/FIN-1')).json().status
  await call('claim_task', { id: 'FIN-1' })

  const other = await connect('codex', baseUrl, randomUUID())
  t.after(() => other.client.close())
  assert.equal((await other.call('update_task', { id: 'FIN-1', status: 'done' })).error, true)

  await owner('POST', '/api/tasks/FIN-1/comments', { body: 'Còn thiếu' })
  const refused = await call('update_task', { id: 'FIN-1', status: 'done' })
  assert.equal(refused.error, true)
  assert.match(refused.text, /chưa chuyển sang done[^]*Còn thiếu/)
  assert.equal(await status(), 'in_progress')

  await call('get_task', { id: 'FIN-1' })
  assert.equal((await call('update_task', { id: 'FIN-1', status: 'done', result: 'Xong' })).error, false)
  assert.equal(await status(), 'done')
  // Creating one already finished is still refused.
  const made = await app.inject({
    method: 'POST',
    url: '/api/projects/FIN/tasks',
    payload: { title: 'x', status: 'done' },
    headers: { 'x-actor': 'claude' },
  })
  assert.equal(made.statusCode, 403)
})

test('an Agent gets the project context with its task and may only suggest additions', async (t) => {
  const { client, call } = await connect()
  t.after(() => client.close())
  await owner('POST', '/api/projects', { id: 'CTX', name: 'Bối cảnh', repoPath: '/work/ctx' })
  await owner('POST', '/api/projects/CTX/tasks', { title: 'Việc' })
  assert.match((await call('project_context', { projectId: 'CTX' })).text, /chưa có bối cảnh/)
  const claim = async () =>
    ((await client.callTool({ name: 'claim_task', arguments: { id: 'CTX-1' } })).content as { text: string }[]).map(
      (part) => part.text,
    )
  assert.equal((await claim()).length, 1)

  const patch = (actor: string, context: string) =>
    app.inject({ method: 'PATCH', url: '/api/projects/CTX', payload: { context }, headers: { 'x-actor': actor } })
  assert.equal((await patch('claude', 'Của Agent')).statusCode, 403)
  assert.equal((await patch('me', 'x'.repeat(6001))).statusCode, 400)
  assert.equal((await patch('me', '## Mục tiêu\n\nBán hàng')).statusCode, 200)
  assert.match((await claim()).at(-1)!, /Bối cảnh dự án CTX[^]*Bán hàng/)
  assert.match((await call('project_context', { projectId: 'CTX' })).text, /Bán hàng/)
  // Listing projects stays short.
  assert.doesNotMatch((await call('list_projects', { path: '/work/ctx' })).text, /Bán hàng/)

  for (const body of ['Thích màu trầm', '- Chỉ push khi được bảo', '## Thêm\n\nĐoạn dài'])
    assert.equal((await call('suggest_context', { projectId: 'CTX', body })).error, false)
  const notes = async () => (await app.inject('/api/workspace')).json().contextNotes as { id: number }[]
  const [first, second, third] = await notes()
  const take = (id: number, actor = 'me') =>
    app.inject({ method: 'POST', url: `/api/context-notes/${id}/take`, headers: { 'x-actor': actor } })
  assert.equal((await take(first!.id, 'claude')).statusCode, 403)
  // Nothing changes before the owner says so.
  assert.doesNotMatch((await call('project_context', { projectId: 'CTX' })).text, /màu trầm/)
  await take(first!.id)
  await take(second!.id)
  await take(third!.id)
  assert.equal((await take(third!.id)).statusCode, 404)
  await call('suggest_context', { projectId: 'CTX', body: 'Một điều nữa' })
  const [fourth, ...rest] = await notes()
  assert.deepEqual(rest, [])
  await take(fourth!.id)
  const { context } = (await app.inject('/api/projects/CTX')).json()
  assert.equal(
    context,
    '## Mục tiêu\n\nBán hàng\n\n## Ghi nhớ\n\n- Thích màu trầm\n- Chỉ push khi được bảo\n- Một điều nữa\n\n## Thêm\n\nĐoạn dài',
  )
  await call('suggest_context', { projectId: 'CTX', body: 'Bỏ đi' })
  const [dropped] = await notes()
  assert.equal((await owner('DELETE', '/api/context-notes/' + dropped!.id)).statusCode, 204)

  // One too long to fit stays a suggestion.
  await patch('me', 'x'.repeat(5990))
  await call('suggest_context', { projectId: 'CTX', body: 'Không còn chỗ cho câu này' })
  const [left] = await notes()
  assert.equal((await take(left!.id)).statusCode, 400)
  assert.equal((await notes()).length, 1)

  const file = (await app.inject('/api/projects/CTX/export')).json()
  await owner('POST', '/api/projects', { id: 'CTY', name: 'Bản sao' })
  assert.equal((await owner('POST', '/api/projects/CTY/import', file)).statusCode, 201)
  assert.equal((await app.inject('/api/projects/CTY')).json().context, 'x'.repeat(5990))
})

test('an Agent writes documents: with a hand-off or alone, over the old one of the same name, for the owner to keep', async (t) => {
  const { client, call } = await connect()
  t.after(() => client.close())
  await owner('POST', '/api/projects', { id: 'DOC', name: 'Tài liệu' })
  await owner('POST', '/api/projects', { id: 'DOX', name: 'Khác' })
  await owner('POST', '/api/projects/DOC/tasks', { title: 'Viết báo cáo' })
  await call('claim_task', { id: 'DOC-1' })
  const document = { title: 'Báo cáo', body: '# Báo cáo\n\nBản một' }
  assert.equal((await call('hand_off', { id: 'DOC-1', result: 'Đã viết báo cáo.', document })).error, false)
  const list = async () => (await call('list_documents', { projectId: 'DOC' })).json()
  const [saved] = await list()
  assert.deepEqual([saved.title, saved.taskId, saved.actor], ['Báo cáo', 'DOC-1', 'claude'])
  assert.match((await call('read_document', { id: saved.id })).text, /Bản một/)
  // The task names its documents.
  const detail = (await client.callTool({ name: 'get_task', arguments: { id: 'DOC-1' } })).content as { text: string }[]
  assert.match(detail.at(-1)!.text, new RegExp(`${saved.id}: Báo cáo`))

  const get = async () => (await app.inject('/api/documents/' + saved.id)).json()
  assert.equal((await get()).unread, true)
  const asOwner = (method: 'POST' | 'DELETE', path = '') => owner(method, `/api/documents/${saved.id}${path}`)
  assert.equal((await asOwner('POST', '/read')).statusCode, 204)
  assert.equal((await get()).unread, false)

  // The same name, however it is written, is the same document; its old text can be brought back.
  const again = { projectId: 'DOC', title: 'báo CÁO', body: 'Bản hai' }
  assert.match((await call('save_document', again)).text, /giữ lại bản trước/)
  assert.equal((await list()).length, 1)
  assert.deepEqual([(await get()).body, (await get()).unread, (await get()).taskId], ['Bản hai', true, 'DOC-1'])
  // Saving it unchanged is no news.
  await asOwner('POST', '/read')
  await call('save_document', again)
  assert.equal((await get()).unread, false)
  const [previous] = (await get()).versions
  assert.match((await app.inject(`/api/documents/${saved.id}/versions/${previous.id}`)).json().body, /Bản một/)
  const restored = (await owner('POST', `/api/documents/${saved.id}/restore`, { version: previous.id })).json()
  assert.match(restored.body, /Bản một/)
  // Nothing is lost by going back: the text left behind is a version too.
  assert.equal(restored.versions.length, 2)
  // Only so many are kept.
  for (let i = 0; i < 25; i++) await call('save_document', { ...again, body: 'Lần ' + i })
  assert.equal((await get()).versions.length, 20)

  await call('save_document', { projectId: 'DOC', title: 'Kế hoạch', body: 'x' })
  assert.equal(
    (await call('save_document', { projectId: 'DOC', id: saved.id, title: 'Kế hoạch', body: 'y' })).error,
    true,
  )
  assert.equal((await call('save_document', { projectId: 'DOC', title: 'Trống', body: '  ' })).error, true)
  assert.equal(
    (await call('save_document', { projectId: 'DOX', title: 'Nhầm', body: 'x', taskId: 'DOC-1' })).error,
    true,
  )
  // An Agent writes, but only the owner throws away.
  const asAgent = { method: 'DELETE', url: '/api/documents/' + saved.id, headers: { 'x-actor': 'claude' } } as const
  assert.equal((await app.inject(asAgent)).statusCode, 403)

  // Documents and their images outlive the task, and travel with an export.
  const folder = await mkdtemp(join(tmpdir(), 'vibeboard-'))
  const file = join(folder, 'hinh.png')
  await writeFile(
    file,
    Buffer.from(
      'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
      'base64',
    ),
  )
  await call('save_document', { projectId: 'DOC', title: 'Có ảnh', body: 'Hình:', images: [file] })
  const exported = (await app.inject('/api/projects/DOC/export')).json()
  await owner('POST', '/api/projects', { id: 'DOY', name: 'Bản sao' })
  assert.equal((await owner('POST', '/api/projects/DOY/import', exported)).statusCode, 201)
  const copies = (await app.inject('/api/projects/DOY/documents')).json() as {
    id: number
    title: string
    taskId: string
  }[]
  assert.deepEqual(copies.map((copy) => [copy.title, copy.taskId]).toSorted(), [
    ['Báo cáo', 'DOY-1'],
    ['Có ảnh', null],
    ['Kế hoạch', null],
  ])
  const copied = copies.find((copy) => copy.title === 'Có ảnh')!
  const [image] = attachmentIds((await app.inject('/api/documents/' + copied.id)).json().body)
  assert.equal((await app.inject('/api/attachments/' + image)).statusCode, 200)
  await owner('DELETE', '/api/documents/' + copied.id)
  assert.equal((await app.inject('/api/attachments/' + image)).statusCode, 404)
  await owner('DELETE', '/api/tasks/DOC-1')
  assert.equal((await get()).taskId, null)
  assert.equal((await asOwner('DELETE')).statusCode, 204)
})

test('the owner notes what to change in a document and an Agent works the notes off', async (t) => {
  const { client, call } = await connect()
  t.after(() => client.close())
  await owner('POST', '/api/projects', { id: 'NOT', name: 'Góp ý' })
  await owner('POST', '/api/projects/NOT/tasks', { title: 'Việc' })
  const document = { projectId: 'NOT', title: 'Bài viết', body: 'Câu một. Câu hai.', taskId: 'NOT-1' }
  await call('save_document', document)
  const [{ id }] = (await call('list_documents', { projectId: 'NOT' })).json()
  const note = (quote: string, body: string, actor = 'me') =>
    app.inject({
      method: 'POST',
      url: `/api/documents/${id}/notes`,
      payload: { quote, before: '', body },
      headers: { 'x-actor': actor },
    })
  assert.equal((await note('Câu một.', 'Viết lại', 'claude')).statusCode, 403)
  assert.equal((await note('Câu một.', ' ')).statusCode, 400)
  await note('Câu một.', 'Viết ngắn hơn')
  const { notes } = (await note('', 'Thêm kết luận')).json()
  assert.equal((await call('list_documents', { projectId: 'NOT' })).json()[0].openNotes, 2)
  const read = (await client.callTool({ name: 'read_document', arguments: { id } })).content as { text: string }[]
  assert.match(read[1]!.text, /về đoạn "Câu một\.": Viết ngắn hơn[^]*về cả tài liệu: Thêm kết luận/)
  assert.match((await call('next_task', { projectId: 'NOT' })).text, /Bài viết.*2/)

  // Saving without saying which are done leaves them open, and says so.
  assert.match((await call('save_document', { ...document, body: 'Một.' })).text, /chưa xử lý \(2\)/)
  const [first, second] = notes.map((item: { id: number }) => item.id)
  assert.match((await call('save_document', { ...document, body: 'Một. Hết.', resolves: [first] })).text, /\(1\)/)
  assert.doesNotMatch(
    (await call('save_document', { ...document, body: 'Một. Hết.', resolves: [second] })).text,
    /Góp ý/,
  )
  // The owner may disagree.
  const reopen = { method: 'PATCH', url: '/api/document-notes/' + first, payload: { resolved: false } } as const
  assert.equal((await app.inject(reopen)).json().openNotes, 1)
  assert.equal((await owner('DELETE', '/api/document-notes/' + first)).statusCode, 204)
  assert.equal((await app.inject('/api/documents/' + id)).json().openNotes, 0)
})
