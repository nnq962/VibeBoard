import { strict as assert } from 'node:assert'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { test } from 'node:test'
import { buildApp } from '../src/app.ts'
import packageJson from '../package.json' with { type: 'json' }
import { createPresence } from '../src/presence.ts'

test('an empty project returns a Vietnamese issue for every required field in one response', async (t) => {
  const app = buildApp({ database: ':memory:', seedDemo: false, serveWeb: false })
  t.after(() => app.close())
  for (const payload of [{}, { name: '  ', id: '' }]) {
    const response = await app.inject({ method: 'POST', url: '/api/projects', payload })
    assert.equal(response.statusCode, 400)
    assert.deepEqual(response.json().issues, [
      { field: 'name', message: 'Nhập tên dự án.' },
      { field: 'id', message: 'Nhập mã dự án.' },
    ])
  }
})

test('Agent creates and claims a task, sends it to review, and the owner approves it', async (t) => {
  const app = buildApp({ database: ':memory:', seedDemo: false, serveWeb: false })
  t.after(() => app.close())
  const post = (url: string, payload: object) => app.inject({ method: 'POST', url, payload })
  const patch = (url: string, payload: object) => app.inject({ method: 'PATCH', url, payload })
  const project = await post('/api/projects', { id: 'P', name: 'Project' })
  assert.equal(project.statusCode, 201)
  assert.equal(project.json().color, 'neutral')
  assert.equal((await post('/api/projects', { id: 'P', name: 'Duplicate' })).statusCode, 409)
  const other = await post('/api/projects', { id: 'Q', name: 'Other', color: 'blue' })
  assert.equal(other.statusCode, 201)
  assert.equal(other.json().color, 'blue')
  assert.equal((await post('/api/projects/Q/tasks', { title: 'Other task' })).json().id, 'Q-1')
  const response = await post('/api/projects/P/tasks', {
    title: 'Test',
    description: 'Check the release',
  })
  assert.equal(response.statusCode, 201)
  assert.equal(response.json().id, 'P-1')
  assert.equal((await post('/api/projects/P/tasks', { title: ' ' })).statusCode, 400)
  const url = '/api/tasks/P-1'
  const updates = await Promise.all([
    patch(url, { status: 'in_progress', expectedVersion: 1 }),
    patch(url, { status: 'in_progress', expectedVersion: 1 }),
  ])
  assert.deepEqual(updates.map((x) => x.statusCode).toSorted(), [200, 409])
  assert.equal(
    (
      await patch(url, {
        title: 'Updated',
        status: 'review',
        assignee: 'agent',
        result: 'Checked',
        expectedVersion: 2,
      })
    ).statusCode,
    200,
  )
  assert.equal((await app.inject('/api/projects/P/tasks?status=review&assignee=agent')).json().length, 1)
  assert.equal((await app.inject('/api/tasks?projectId=Q&status=review')).json().length, 0)
  const approve = { status: 'done', expectedVersion: 3 }
  const byAgent = await patch(url, approve)
  assert.equal(byAgent.statusCode, 403)
  assert.match(byAgent.json().error, /Chỉ chủ dự án/)
  assert.equal((await post('/api/projects/P/tasks', { title: 'Skip review', status: 'done' })).statusCode, 403)
  const approved = await app.inject({ method: 'PATCH', url, payload: approve, headers: { 'x-actor': 'me' } })
  assert.equal(approved.json().result, 'Checked')
  const since = approved.json().updatedAt
  assert.equal((await app.inject('/api/tasks?updatedSince=' + since)).json().length, 0)
  assert.equal((await app.inject('/api/tasks?updatedSince=2000-01-01T00:00:00Z')).json().length, 2)
  assert.equal((await app.inject('/api/tasks?updatedSince=yesterday')).statusCode, 400)
  assert.equal((await app.inject('/api/health')).json().version, packageJson.version)
  const setup = (await app.inject('/api/agent-setup')).json()
  assert.equal(setup.mcpCommand[0], 'node')
  assert.match(setup.mcpCommand[1], /packages\/mcp\/src\/index\.ts$/)
  assert.equal((await patch(url, { status: 'bogus' })).statusCode, 400)
  assert.equal((await app.inject(url)).json().description, 'Check the release')
  assert.equal((await app.inject({ method: 'DELETE', url: '/api/projects/P' })).statusCode, 204)
  assert.equal((await app.inject(url)).statusCode, 404)
  assert.equal((await app.inject('/api/tasks/Q-1')).statusCode, 200)
})

test('data survives a restart and a deleted example project stays deleted', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'vibeboard-'))
  const database = join(dir, 'store.sqlite')
  let app = buildApp({ database, serveWeb: false })
  try {
    assert.equal((await app.inject('/api/projects/VB')).json().isDemo, true)
    await app.inject({ method: 'DELETE', url: '/api/projects/VB' })
    await app.inject({ method: 'POST', url: '/api/projects', payload: { id: 'REAL', name: 'Real' } })
    await app.inject({
      method: 'POST',
      url: '/api/projects/REAL/tasks',
      payload: { title: 'Persist me' },
    })
    await app.close()
    app = buildApp({ database, serveWeb: false })
    const { projects, tasks } = (await app.inject('/api/workspace')).json()
    assert.deepEqual(
      projects.map((p: { id: string }) => p.id),
      ['REAL'],
    )
    assert.equal(tasks[0].title, 'Persist me')
  } finally {
    await app.close()
    rmSync(dir, { recursive: true, force: true })
  }
})

test('every change is recorded with its actor, and comments travel with a status change', async (t) => {
  const app = buildApp({ database: ':memory:', seedDemo: false, serveWeb: false })
  t.after(() => app.close())
  const as = (actor: string | undefined, method: 'POST' | 'PATCH', url: string, payload: object) =>
    app.inject({ method, url, payload, headers: actor ? { 'x-actor': actor } : {} })
  await as('me', 'POST', '/api/projects', { id: 'H', name: 'History' })
  assert.equal((await as('me', 'POST', '/api/projects/H/tasks', { title: 'Log' })).json().updatedBy, 'me')

  const claimed = await as(undefined, 'PATCH', '/api/tasks/H-1', { status: 'in_progress', expectedVersion: 1 })
  assert.equal(claimed.json().updatedBy, 'agent')
  const handoff = await as('codex', 'PATCH', '/api/tasks/H-1', {
    status: 'review',
    result: 'Done',
    comment: 'Ready for you',
    expectedVersion: 2,
  })
  assert.equal(handoff.json().updatedBy, 'codex')
  const comment = await as('me', 'POST', '/api/tasks/H-1/comments', { body: '  Email is still empty  ' })
  assert.equal(comment.statusCode, 201)
  assert.equal(comment.json().body, 'Email is still empty')
  assert.equal((await as('me', 'PATCH', '/api/tasks/H-1', { comment: 'Only a note' })).json().version, 4)
  assert.equal((await as('me', 'PATCH', '/api/tasks/H-1', { comment: '' })).statusCode, 400)
  assert.equal((await as('me', 'POST', '/api/tasks/H-1/comments', { body: ' ' })).statusCode, 400)
  assert.equal((await as('bad\nname', 'POST', '/api/tasks/H-1/comments', { body: 'x' })).statusCode, 400)
  assert.equal((await as('me', 'POST', '/api/tasks/H-9/comments', { body: 'x' })).statusCode, 404)

  const events = (await app.inject('/api/tasks/H-1/events')).json()
  assert.deepEqual(
    events.map((e: { actor: string; kind: string; body: string }) => [e.actor, e.kind, e.body]),
    [
      ['me', 'created', ''],
      ['agent', 'updated', ''],
      ['codex', 'updated', 'Ready for you'],
      ['me', 'comment', 'Email is still empty'],
      ['me', 'comment', 'Only a note'],
    ],
  )
  assert.deepEqual(events[2].changes, [{ field: 'result' }, { field: 'status', from: 'in_progress', to: 'review' }])
  const { handoffs } = (await app.inject('/api/workspace')).json()
  assert.deepEqual(
    handoffs.map((h: { taskId: string; actor: string; note: string }) => [h.taskId, h.actor, h.note]),
    [['H-1', 'codex', 'Ready for you']],
  )
  const returned = await as('me', 'PATCH', '/api/tasks/H-1', { status: 'in_progress', comment: 'Fix the email' })
  assert.deepEqual(
    (await app.inject('/api/workspace'))
      .json()
      .returns.map((r: { taskId: string; note: string }) => [r.taskId, r.note]),
    [['H-1', 'Fix the email']],
  )
  // Claiming again keeps the mark; handing off clears it.
  await as('codex', 'PATCH', '/api/tasks/H-1', { assignee: 'agent', expectedVersion: returned.json().version })
  assert.equal((await app.inject('/api/workspace')).json().returns.length, 1)
  await as('codex', 'PATCH', '/api/tasks/H-1', { status: 'review' })
  assert.equal((await app.inject('/api/workspace')).json().returns.length, 0)
  assert.equal((await app.inject('/api/tasks/H-9/events')).statusCode, 404)
  await app.inject({ method: 'DELETE', url: '/api/tasks/H-1' })
  await as('me', 'POST', '/api/projects/H/tasks', { title: 'Next' })
  assert.equal((await app.inject('/api/tasks/H-2/events')).json().length, 1)
})

test('a database from version 1.0.0 is upgraded in place and keeps its tasks', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'vibeboard-'))
  const database = join(dir, 'old.sqlite')
  const old = new DatabaseSync(database)
  old.exec(readFileSync(new URL('../migrations/001-initial.sql', import.meta.url), 'utf8'))
  old.exec(`INSERT INTO projects (id, name, description, repoPath, color, nextNumber, createdAt)
    VALUES ('OLD', 'Old', '', '', 'neutral', 2, '2026-01-01T00:00:00.000Z');
    INSERT INTO tasks (id, projectId, title, description, result, status, priority, assignee, createdAt, updatedAt)
    VALUES ('OLD-1', 'OLD', 'Kept', '', '', 'todo', 'normal', 'agent', '2026-01-01T00:00:00.000Z', '2026-01-01T00:00:00.000Z');
    PRAGMA user_version = 1;`)
  old.close()
  const app = buildApp({ database, serveWeb: false })
  try {
    const { projects, tasks } = (await app.inject('/api/workspace')).json()
    assert.deepEqual(
      projects.map((p: { id: string }) => p.id),
      ['OLD'],
    )
    assert.equal(tasks[0].updatedBy, '')
    assert.deepEqual((await app.inject('/api/tasks/OLD-1/events')).json(), [])
    const saved = await app.inject({ method: 'PATCH', url: '/api/tasks/OLD-1', payload: { status: 'review' } })
    assert.equal(saved.json().updatedBy, 'agent')
  } finally {
    await app.close()
    rmSync(dir, { recursive: true, force: true })
  }
})

test('MCP sessions report in, leave, and expire; the workspace carries them with recent activity', async (t) => {
  const app = buildApp({ database: ':memory:', seedDemo: false, serveWeb: false })
  t.after(() => app.close())
  const sessionId = '0b9a3a1e-6f7c-4d55-9a57-3f0f6b2e8c11'
  const beat = (payload: object, actor = 'claude') =>
    app.inject({ method: 'POST', url: '/api/agents/heartbeat', payload, headers: { 'x-actor': actor } })
  const first = await beat({ sessionId, client: 'claude-code', cwd: '/work/web' })
  assert.equal(first.statusCode, 200)
  assert.equal(first.json().actor, 'claude')
  const again = (await beat({ sessionId })).json()
  assert.equal(again.connectedAt, first.json().connectedAt)
  assert.equal((await beat({ sessionId: 'nope' })).statusCode, 400)
  assert.deepEqual(
    (await app.inject('/api/agents')).json().map((s: { sessionId: string }) => s.sessionId),
    [sessionId],
  )

  await app.inject({ method: 'POST', url: '/api/projects', payload: { id: 'A', name: 'Activity' } })
  await app.inject({ method: 'POST', url: '/api/projects/A/tasks', payload: { title: 'First' } })
  await app.inject({ method: 'POST', url: '/api/tasks/A-1/comments', payload: { body: 'Hi' } })
  const activity = (await app.inject('/api/events?limit=1')).json()
  assert.deepEqual(
    activity.map((e: { kind: string; taskTitle: string; projectId: string }) => [e.kind, e.taskTitle, e.projectId]),
    [['comment', 'First', 'A']],
  )
  assert.equal((await app.inject('/api/events?limit=0')).statusCode, 400)
  const workspace = (await app.inject('/api/workspace')).json()
  assert.equal(workspace.agents.length, 1)
  assert.equal(workspace.activity.length, 2)

  assert.equal((await app.inject({ method: 'DELETE', url: '/api/agents/' + sessionId })).statusCode, 204)
  assert.deepEqual((await app.inject('/api/agents')).json(), [])
})

test('a session that stops reporting drops off after its time-to-live', () => {
  let time = Date.parse('2026-12-10T08:00:00Z')
  const presence = createPresence(75_000, () => time)
  presence.beat({ sessionId: 's1', client: '', cwd: '' }, 'claude')
  time += 60_000
  presence.beat({ sessionId: 's2', client: '', cwd: '' }, 'codex')
  assert.deepEqual(
    presence.list().map((s) => s.actor),
    ['claude', 'codex'],
  )
  time += 20_000
  assert.deepEqual(
    presence.list().map((s) => s.actor),
    ['codex'],
  )
})
