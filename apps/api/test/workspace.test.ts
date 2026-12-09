import { strict as assert } from 'node:assert'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { buildApp } from '../src/app.ts'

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
  assert.deepEqual(updates.map((x) => x.statusCode).sort(), [200, 409])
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
  assert.equal((await patch(url, { status: 'done', expectedVersion: 3 })).json().result, 'Checked')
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
