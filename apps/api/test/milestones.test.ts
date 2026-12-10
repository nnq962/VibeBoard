import { strict as assert } from 'node:assert'
import { test } from 'node:test'
import { buildApp } from '../src/app.ts'

function setup() {
  const app = buildApp({ database: ':memory:', seedDemo: false, serveWeb: false })
  const send = (method: 'GET' | 'POST' | 'PATCH' | 'DELETE', url: string, payload?: object) =>
    app.inject({ method, url, payload, headers: { 'x-actor': 'me' } })
  return { app, send }
}

test('milestones belong to one project, keep unique names in any case, and keep an order', async (t) => {
  const { app, send } = setup()
  t.after(() => app.close())
  await send('POST', '/api/projects', { id: 'MILU', name: 'Milu' })
  await send('POST', '/api/projects', { id: 'OTHER', name: 'Other' })
  const first = await send('POST', '/api/projects/MILU/milestones', { name: '1.0', dueDate: '2026-12-31' })
  assert.equal(first.statusCode, 201)
  assert.deepEqual(
    { name: first.json().name, position: first.json().position, closed: first.json().closed },
    { name: '1.0', position: 0, closed: false },
  )
  await send('POST', '/api/projects/MILU/milestones', { name: 'Beta' })
  await send('POST', '/api/projects/MILU/milestones', { name: 'Đợt cuối' })
  assert.equal((await send('POST', '/api/projects/MILU/milestones', { name: 'BETA' })).statusCode, 409)
  assert.equal((await send('POST', '/api/projects/MILU/milestones', { name: 'ĐỢT CUỐI' })).statusCode, 409)
  assert.equal((await send('POST', '/api/projects/MILU/milestones', { name: 'x'.repeat(41) })).statusCode, 400)
  assert.equal(
    (await send('POST', '/api/projects/MILU/milestones', { name: 'Y', dueDate: '2026-02-30' })).statusCode,
    400,
  )
  // The same name in another project is fine.
  assert.equal((await send('POST', '/api/projects/OTHER/milestones', { name: 'Beta' })).statusCode, 201)

  const beta = (await send('GET', '/api/projects/MILU/milestones')).json()[1]
  const moved = await send('PATCH', `/api/milestones/${beta.id}`, { position: 0, closed: true })
  assert.equal(moved.json().closed, true)
  assert.deepEqual(
    (await send('GET', '/api/projects/MILU/milestones')).json().map((m: { name: string }) => m.name),
    ['Beta', '1.0', 'Đợt cuối'],
  )
  assert.equal((await send('PATCH', `/api/milestones/${beta.id}`, { name: '1.0' })).statusCode, 409)
  assert.equal((await send('PATCH', '/api/milestones/999', { closed: true })).statusCode, 404)
  assert.equal((await send('PATCH', '/api/milestones/abc', { closed: true })).statusCode, 404)
})

test('a task takes only its own project milestone, and loses it when the milestone goes', async (t) => {
  const { app, send } = setup()
  t.after(() => app.close())
  await send('POST', '/api/projects', { id: 'MILU', name: 'Milu' })
  await send('POST', '/api/projects', { id: 'OTHER', name: 'Other' })
  await send('POST', '/api/projects/MILU/milestones', { name: '1.1' })
  await send('POST', '/api/projects/OTHER/milestones', { name: 'Riêng' })

  const created = await send('POST', '/api/projects/MILU/tasks', { title: 'Có mốc', milestone: '1.1' })
  assert.equal(created.json().milestone, '1.1')
  const foreign = await send('POST', '/api/projects/MILU/tasks', { title: 'Sai', milestone: 'Riêng' })
  assert.equal(foreign.statusCode, 400)
  assert.equal(foreign.json().error, 'Dự án MILU không có mốc "Riêng". Mốc hợp lệ: 1.1.')
  assert.equal((await send('PATCH', '/api/tasks/MILU-1', { milestone: 'Riêng', expectedVersion: 1 })).statusCode, 400)
  assert.equal((await send('GET', '/api/tasks/MILU-1')).json().version, 1)

  // Active milestone of the project, by name in any case.
  const project = await send('PATCH', '/api/projects/MILU', { activeMilestone: '1.1' })
  assert.equal(project.json().activeMilestone, '1.1')
  assert.equal((await send('PATCH', '/api/projects/MILU', { activeMilestone: 'Riêng' })).statusCode, 400)
  const workspace = (await send('GET', '/api/workspace')).json()
  assert.deepEqual(
    workspace.milestones.map((m: { projectId: string; name: string }) => `${m.projectId}:${m.name}`),
    ['MILU:1.1', 'OTHER:Riêng'],
  )

  const id = workspace.milestones[0].id
  assert.equal((await send('DELETE', `/api/milestones/${id}`)).statusCode, 204)
  assert.equal((await send('GET', '/api/tasks/MILU-1')).json().milestone, null)
  assert.equal((await send('GET', '/api/projects/MILU')).json().activeMilestone, null)
  // Deleting the project takes its milestones with it.
  await send('DELETE', '/api/projects/OTHER')
  assert.deepEqual((await send('GET', '/api/workspace')).json().milestones, [])
})
