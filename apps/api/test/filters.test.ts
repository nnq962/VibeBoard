import { strict as assert } from 'node:assert'
import { test } from 'node:test'
import { buildApp } from '../src/app.ts'

test('task lists filter by milestone, labels, due date and words', async (t) => {
  const app = buildApp({ database: ':memory:', seedDemo: false, serveWeb: false })
  t.after(() => app.close())
  const send = (url: string, payload: object) =>
    app.inject({ method: 'POST', url, payload, headers: { 'x-actor': 'me' } })
  await send('/api/projects', { id: 'FIL', name: 'Lọc' })
  await send('/api/projects', { id: 'OTH', name: 'Khác' })
  for (const name of ['1.0', 'Giao diện']) await send('/api/projects/FIL/milestones', { name })
  await send('/api/projects/OTH/milestones', { name: '1.0' })
  for (const name of ['ui', 'bug', 'docs']) await send('/api/projects/FIL/labels', { name })
  await send('/api/projects/FIL/tasks', {
    title: 'Nút đăng nhập',
    milestone: '1.0',
    labels: ['ui'],
    dueDate: '2026-12-20',
  })
  await send('/api/projects/FIL/tasks', {
    title: 'Lỗi lưu',
    milestone: 'Giao diện',
    labels: ['bug'],
    dueDate: '2026-12-24',
  })
  await send('/api/projects/FIL/tasks', { title: 'Hướng dẫn', labels: ['docs'], description: 'Viết README' })
  await send('/api/projects/OTH/tasks', { title: 'Việc khác', milestone: '1.0' })
  const ids = async (query: string, scope = '/api/projects/FIL/tasks') => {
    const response = await app.inject(scope + query)
    assert.equal(response.statusCode, 200, query)
    return response
      .json()
      .map((task: { id: string }) => task.id)
      .toSorted()
  }
  assert.deepEqual(await ids('?milestone=1.0'), ['FIL-1'])
  assert.deepEqual(await ids('?milestone=giao%20di%E1%BB%87n'), ['FIL-2']) // any case
  assert.deepEqual(await ids('?milestone=none'), ['FIL-3'])
  assert.deepEqual(await ids('?milestone=1.0', '/api/tasks'), ['FIL-1', 'OTH-1']) // across projects by name
  assert.deepEqual(await ids('?label=ui&label=bug'), ['FIL-1', 'FIL-2'])
  assert.deepEqual(await ids('?label=DOCS'), ['FIL-3'])
  assert.deepEqual(await ids('?dueBefore=2026-12-20'), ['FIL-1']) // on or before
  assert.deepEqual(await ids('?dueBefore=2026-12-31&label=bug'), ['FIL-2'])
  assert.deepEqual(await ids('?q=dang%20nhap'), ['FIL-1']) // accents ignored
  assert.deepEqual(await ids('?q=giao%20dien'), ['FIL-2']) // finds the milestone name
  assert.deepEqual(await ids('?q=docs'), ['FIL-3']) // and label names
  assert.deepEqual(await ids('?q=readme'), ['FIL-3'])
  assert.equal((await app.inject('/api/tasks?dueBefore=20/12/2026')).statusCode, 400)
})
