import { strict as assert } from 'node:assert'
import { test } from 'node:test'
import { buildApp } from '../src/app.ts'

test('a task has an optional due date that must be a real day', async (t) => {
  const app = buildApp({ database: ':memory:', seedDemo: false, serveWeb: false })
  t.after(() => app.close())
  const send = (method: 'POST' | 'PATCH', url: string, payload: object) =>
    app.inject({ method, url, payload, headers: { 'x-actor': 'me' } })
  await send('POST', '/api/projects', { id: 'DUE', name: 'Hạn' })
  const created = await send('POST', '/api/projects/DUE/tasks', { title: 'Có hạn', dueDate: '2026-12-24' })
  assert.equal(created.json().dueDate, '2026-12-24')
  assert.equal((await send('POST', '/api/projects/DUE/tasks', { title: 'Không hạn' })).json().dueDate, null)
  for (const dueDate of ['24/12/2026', '2026-02-30', '2026-13-01']) {
    assert.equal((await send('POST', '/api/projects/DUE/tasks', { title: 'Sai', dueDate })).statusCode, 400, dueDate)
  }
  const moved = await send('PATCH', '/api/tasks/DUE-1', { dueDate: '2027-01-05', expectedVersion: 1 })
  assert.deepEqual([moved.json().dueDate, moved.json().version], ['2027-01-05', 2])
  assert.equal((await send('PATCH', '/api/tasks/DUE-1', { dueDate: '2027-01-06', expectedVersion: 1 })).statusCode, 409)
  assert.equal((await send('PATCH', '/api/tasks/DUE-1', { dueDate: null })).json().dueDate, null)
})
