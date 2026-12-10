import { strict as assert } from 'node:assert'
import { test } from 'node:test'
import { buildApp } from '../src/app.ts'

function setup() {
  const app = buildApp({ database: ':memory:', seedDemo: false, serveWeb: false })
  const send = (method: 'GET' | 'POST' | 'PATCH' | 'DELETE', url: string, payload?: object) =>
    app.inject({ method, url, payload, headers: { 'x-actor': 'me' } })
  return { app, send }
}

test('labels are named per project, colored, and unique in any case', async (t) => {
  const { app, send } = setup()
  t.after(() => app.close())
  await send('POST', '/api/projects', { id: 'MILU', name: 'Milu' })
  const ui = await send('POST', '/api/projects/MILU/labels', { name: 'UI', color: 'blue' })
  assert.equal(ui.statusCode, 201)
  assert.deepEqual({ name: ui.json().name, color: ui.json().color }, { name: 'UI', color: 'blue' })
  assert.equal((await send('POST', '/api/projects/MILU/labels', { name: 'bug' })).json().color, 'neutral')
  assert.equal((await send('POST', '/api/projects/MILU/labels', { name: 'ui' })).statusCode, 409)
  assert.equal((await send('POST', '/api/projects/MILU/labels', { name: 'x'.repeat(25) })).statusCode, 400)
  assert.equal((await send('POST', '/api/projects/MILU/labels', { name: 'đỏ', color: 'pink' })).statusCode, 400)
  assert.deepEqual(
    (await send('GET', '/api/projects/MILU/labels')).json().map((l: { name: string }) => l.name),
    ['bug', 'UI'],
  )
  assert.equal((await send('PATCH', `/api/labels/${ui.json().id}`, { name: 'BUG' })).statusCode, 409)
  assert.equal((await send('PATCH', `/api/labels/${ui.json().id}`, { color: 'rose' })).json().color, 'rose')
  assert.equal((await send('PATCH', '/api/labels/999', { color: 'rose' })).statusCode, 404)
})

test('a task carries label names; unknown names are refused with the valid list, never created', async (t) => {
  const { app, send } = setup()
  t.after(() => app.close())
  await send('POST', '/api/projects', { id: 'MILU', name: 'Milu' })
  await send('POST', '/api/projects', { id: 'OTHER', name: 'Other' })
  for (const name of ['ui', 'bug']) await send('POST', '/api/projects/MILU/labels', { name })
  await send('POST', '/api/projects/OTHER/labels', { name: 'riêng' })

  // Names in any case and repeated collapse to the label as it is spelled.
  const created = await send('POST', '/api/projects/MILU/tasks', { title: 'Nút', labels: ['UI', 'ui', 'Bug'] })
  assert.equal(created.statusCode, 201)
  assert.deepEqual(created.json().labels, ['bug', 'ui'])

  const unknown = await send('POST', '/api/projects/MILU/tasks', { title: 'Sai', labels: ['ui', 'riêng', 'gấp'] })
  assert.equal(unknown.statusCode, 400)
  assert.equal(unknown.json().error, 'Dự án MILU không có nhãn "riêng", "gấp". Nhãn hợp lệ: bug, ui.')
  assert.equal((await send('GET', '/api/projects/MILU/labels')).json().length, 2)

  const patched = await send('PATCH', '/api/tasks/MILU-1', { labels: ['bug'], expectedVersion: 1 })
  assert.deepEqual(patched.json().labels, ['bug'])
  assert.equal(patched.json().version, 2)
  assert.equal((await send('PATCH', '/api/tasks/MILU-1', { labels: ['gấp'] })).statusCode, 400)
  assert.deepEqual((await send('GET', '/api/tasks/MILU-1')).json().labels, ['bug'])

  const bug = (await send('GET', '/api/projects/MILU/labels')).json().find((l: { name: string }) => l.name === 'bug')
  await send('PATCH', `/api/labels/${bug.id}`, { name: 'lỗi' })
  assert.deepEqual((await send('GET', '/api/tasks/MILU-1')).json().labels, ['lỗi'])
  assert.equal((await send('DELETE', `/api/labels/${bug.id}`)).statusCode, 204)
  assert.deepEqual((await send('GET', '/api/tasks/MILU-1')).json().labels, [])
  const workspace = (await send('GET', '/api/workspace')).json()
  assert.deepEqual(
    workspace.labels.map((l: { projectId: string; name: string }) => `${l.projectId}:${l.name}`),
    ['MILU:ui', 'OTHER:riêng'],
  )
})
