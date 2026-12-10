import { strict as assert } from 'node:assert'
import { test } from 'node:test'
import { buildApp } from '../src/app.ts'

test('tasks keep a place in their lane: new ones on top, moved ones where they are dropped', async (t) => {
  const app = buildApp({ database: ':memory:', seedDemo: false, serveWeb: false })
  t.after(() => app.close())
  const send = (method: 'POST' | 'PATCH', url: string, payload: object) =>
    app.inject({ method, url, payload, headers: { 'x-actor': 'me' } })
  await send('POST', '/api/projects', { id: 'ORD', name: 'Thứ tự' })
  await send('POST', '/api/projects', { id: 'OTH', name: 'Khác' })
  for (const title of ['A', 'B', 'C', 'D']) await send('POST', '/api/projects/ORD/tasks', { title })
  await send('POST', '/api/projects/OTH/tasks', { title: 'X' })
  const lane = async (status: string, project = 'ORD') =>
    (await app.inject(`/api/projects/${project}/tasks?status=${status}`))
      .json()
      .toSorted((a: { rank: number }, b: { rank: number }) => a.rank - b.rank)
      .map((task: { title: string }) => task.title)

  // Newest first, as the board always showed.
  assert.deepEqual(await lane('todo'), ['D', 'C', 'B', 'A'])

  // Between two tasks, without a new version or a history entry.
  const moved = await send('PATCH', '/api/tasks/ORD-1', { placeBefore: 'ORD-3', expectedVersion: 1 })
  assert.equal(moved.statusCode, 200)
  assert.equal(moved.json().version, 1)
  assert.deepEqual(await lane('todo'), ['D', 'A', 'C', 'B'])
  assert.equal((await app.inject('/api/tasks/ORD-1/events')).json().length, 1)

  // At the end, and many times between the same two so the ranks get tight.
  await send('PATCH', '/api/tasks/ORD-4', { placeBefore: null })
  assert.deepEqual(await lane('todo'), ['A', 'C', 'B', 'D'])
  for (let i = 0; i < 60; i++) {
    await send('PATCH', '/api/tasks/ORD-3', { placeBefore: 'ORD-2' })
    await send('PATCH', '/api/tasks/ORD-2', { placeBefore: 'ORD-3' })
  }
  assert.deepEqual(await lane('todo'), ['A', 'B', 'C', 'D'])

  // Into another lane at a chosen place; without one, a lane change goes to the top.
  await send('PATCH', '/api/tasks/ORD-1', { status: 'in_progress' })
  await send('PATCH', '/api/tasks/ORD-2', { status: 'in_progress' })
  assert.deepEqual(await lane('in_progress'), ['B', 'A'])
  const placed = await send('PATCH', '/api/tasks/ORD-3', { status: 'in_progress', placeBefore: 'ORD-1' })
  assert.equal(placed.json().version, 2) // a status change is a change
  assert.deepEqual(await lane('in_progress'), ['B', 'C', 'A'])
  assert.deepEqual(await lane('todo'), ['D'])

  // The order across projects keeps each project's order.
  await send('PATCH', '/api/tasks/OTH-1', { status: 'in_progress', placeBefore: 'ORD-1' })
  assert.deepEqual(await lane('in_progress'), ['B', 'C', 'A'])
  assert.deepEqual(await lane('in_progress', 'OTH'), ['X'])

  // Places that cannot be.
  const wrongLane = await send('PATCH', '/api/tasks/ORD-4', { placeBefore: 'ORD-1' })
  assert.equal(wrongLane.statusCode, 400)
  assert.match(wrongLane.json().error, /ORD-1 ở cột khác/)
  assert.equal((await send('PATCH', '/api/tasks/ORD-4', { placeBefore: 'ORD-99' })).statusCode, 400)
  assert.equal((await send('PATCH', '/api/tasks/ORD-4', { placeBefore: 'ORD-4' })).statusCode, 400)
  assert.equal((await send('PATCH', '/api/tasks/ORD-4', { placeBefore: null, expectedVersion: 9 })).statusCode, 409)
})
