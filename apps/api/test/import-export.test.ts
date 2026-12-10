import { strict as assert } from 'node:assert'
import { test } from 'node:test'
import { buildApp } from '../src/app.ts'

test('a project exports to JSON and imports into an empty project with the same data', async (t) => {
  const app = buildApp({ database: ':memory:', seedDemo: false, serveWeb: false })
  t.after(() => app.close())
  const send = (method: 'POST' | 'PATCH' | 'DELETE', url: string, payload?: object, actor = 'me') =>
    app.inject({ method, url, payload, headers: { 'x-actor': actor } })
  await send('POST', '/api/projects', { id: 'SRC', name: 'Nguồn', color: 'teal' })
  for (const name of ['1.0', '1.1']) await send('POST', '/api/projects/SRC/milestones', { name, dueDate: '2027-01-15' })
  await send('PATCH', '/api/projects/SRC', { activeMilestone: '1.1' })
  for (const name of ['ui', 'bug']) await send('POST', '/api/projects/SRC/labels', { name, color: 'rose' })
  await send('POST', '/api/projects/SRC/tasks', { title: 'Bỏ đi' })
  await send('DELETE', '/api/tasks/SRC-1')
  await send('POST', '/api/projects/SRC/tasks', { title: 'Một', milestone: '1.0', labels: ['ui'] }, 'codex')
  await send(
    'PATCH',
    '/api/tasks/SRC-2',
    { status: 'review', result: 'Xong', verify: 'Mở', comment: 'Xem giúp' },
    'codex',
  )
  await send('PATCH', '/api/tasks/SRC-2', { status: 'done' })
  await send('POST', '/api/projects/SRC/tasks', { title: 'Hai', labels: ['bug', 'ui'], dueDate: '2026-12-31' })
  await send('POST', '/api/tasks/SRC-3/comments', { body: 'Ghi chú' }, 'claude')

  const exported = await app.inject('/api/projects/SRC/export')
  assert.equal(exported.statusCode, 200)
  assert.match(
    String(exported.headers['content-disposition']),
    /attachment; filename="vibeboard-SRC-\d{4}-\d{2}-\d{2}\.json"/,
  )
  const file = exported.json()
  assert.equal(file.format, 'vibeboard-project')
  assert.equal(file.version, 1)
  assert.deepEqual(file.milestones, [
    { name: '1.0', dueDate: '2027-01-15', closed: false },
    { name: '1.1', dueDate: '2027-01-15', closed: false },
  ])
  assert.deepEqual(file.labels, [
    { name: 'bug', color: 'rose' },
    { name: 'ui', color: 'rose' },
  ])
  assert.deepEqual(
    file.tasks.map((task: { title: string }) => task.title),
    ['Một', 'Hai'],
  )

  await send('POST', '/api/projects', { id: 'DST', name: 'Đích' })
  await send('POST', '/api/projects/DST/labels', { name: 'UI', color: 'blue' }) // already there: kept as is
  // An Agent may not import, even into an empty project.
  const agent = await send('POST', '/api/projects/DST/import', file, 'codex')
  assert.equal(agent.statusCode, 403)
  const imported = await send('POST', '/api/projects/DST/import', file)
  assert.equal(imported.statusCode, 201)
  assert.deepEqual(imported.json(), { tasks: 2, events: 5, createdMilestones: ['1.0', '1.1'], createdLabels: ['bug'] })

  const source = (await app.inject('/api/projects/SRC/tasks')).json().toReversed()
  const copy = (await app.inject('/api/projects/DST/tasks')).json().toReversed()
  assert.deepEqual(
    copy.map((task: { id: string }) => task.id),
    ['DST-1', 'DST-2'],
  )
  const comparable = ({ id: _id, projectId: _p, version: _v, rank: _r, labels, ...task }: Record<string, unknown>) => ({
    ...task,
    labels: (labels as string[]).map((name) => name.toLowerCase()),
  })
  assert.deepEqual(copy.map(comparable), source.map(comparable))
  assert.equal(copy[0].status, 'done')
  assert.deepEqual(copy[1].labels, ['bug', 'UI'])
  for (const [from, to] of [
    ['SRC-2', 'DST-1'],
    ['SRC-3', 'DST-2'],
  ]) {
    const strip = ({ id: _id, taskId: _task, ...event }: Record<string, unknown>) => event
    const before = (await app.inject(`/api/tasks/${from}/events`)).json().map(strip)
    const after = (await app.inject(`/api/tasks/${to}/events`)).json().map(strip)
    assert.deepEqual(after, before)
  }
  assert.equal((await app.inject('/api/projects/DST')).json().activeMilestone, '1.1')

  // A project that has tasks refuses another import.
  const again = await send('POST', '/api/projects/DST/import', file)
  assert.equal(again.statusCode, 409)
  assert.match(again.json().error, /đã có công việc/)
  assert.equal((await app.inject('/api/projects/DST/tasks')).json().length, 2)

  // A wrong file is a 400 and leaves nothing behind.
  await send('POST', '/api/projects', { id: 'BAD', name: 'Lỗi' })
  assert.equal((await send('POST', '/api/projects/BAD/import', { format: 'other', version: 1 })).statusCode, 400)
  const broken = structuredClone(file)
  broken.tasks[1].createdAt = 'hôm qua'
  assert.equal((await send('POST', '/api/projects/BAD/import', broken)).statusCode, 400)
  assert.deepEqual((await app.inject('/api/projects/BAD/milestones')).json(), [])
  assert.equal((await send('POST', '/api/projects/NONE/import', file)).statusCode, 404)
})

test('an import creates milestones and labels that only tasks mention, and history-less tasks get a created entry', async (t) => {
  const app = buildApp({ database: ':memory:', seedDemo: false, serveWeb: false })
  t.after(() => app.close())
  await app.inject({ method: 'POST', url: '/api/projects', payload: { id: 'NEW', name: 'Mới' } })
  const response = await app.inject({
    method: 'POST',
    url: '/api/projects/NEW/import',
    headers: { 'x-actor': 'me' },
    payload: {
      format: 'vibeboard-project',
      version: 1,
      project: { id: 'OLD', name: 'Cũ' },
      tasks: [
        {
          title: 'Tay',
          milestone: 'Beta',
          labels: ['gấp'],
          createdAt: '2026-01-02T03:04:05.000Z',
          updatedAt: '2026-01-03T03:04:05.000Z',
        },
      ],
    },
  })
  assert.equal(response.statusCode, 201)
  assert.deepEqual(response.json().createdMilestones, ['Beta'])
  assert.deepEqual(response.json().createdLabels, ['gấp'])
  const task = (await app.inject('/api/tasks/NEW-1')).json()
  assert.deepEqual([task.milestone, task.labels, task.createdAt], ['Beta', ['gấp'], '2026-01-02T03:04:05.000Z'])
  const events = (await app.inject('/api/tasks/NEW-1/events')).json()
  assert.deepEqual(
    events.map((e: { kind: string; actor: string; createdAt: string }) => [e.kind, e.actor, e.createdAt]),
    [['created', 'me', '2026-01-02T03:04:05.000Z']],
  )
})
