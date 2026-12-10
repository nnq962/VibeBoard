import { strict as assert } from 'node:assert'
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { buildApp } from '../src/app.ts'

const day = 24 * 60 * 60 * 1000
const ago = (days: number) => new Date(Date.now() - days * day).toISOString()
const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, ...Buffer.alloc(5000)])

test('storage is reported, and finished tasks are cleared by hand or after a while', async (t) => {
  const database = join(mkdtempSync(join(tmpdir(), 'vibeboard-')), 'board.sqlite')
  const open = () => buildApp({ database, seedDemo: false, serveWeb: false })
  let app = open()
  t.after(() => app.close())
  const send = (method: 'GET' | 'POST' | 'PATCH' | 'DELETE', url: string, payload?: object, actor = 'me') =>
    app.inject({ method, url, payload, headers: { 'x-actor': actor } })
  // Imported, so that they can have been finished long ago.
  const task = (title: string, age: number, status = 'done') => ({
    title,
    status,
    createdAt: ago(age),
    updatedAt: ago(age),
  })
  const fill = async (id: string, tasks: object[]) => {
    await send('POST', '/api/projects', { id, name: id })
    const file = { format: 'vibeboard-project', version: 1, project: { id, name: id }, tasks }
    assert.equal((await send('POST', `/api/projects/${id}/import`, file)).statusCode, 201)
  }
  await fill('OLD', [task('A', 400), task('B', 100), task('Còn dở', 400, 'review'), task('Mới nhắc tới', 400)])
  await fill('NEW', [task('C', 10), task('D', 200)])
  await send('POST', '/api/tasks/OLD-4/comments', { body: 'Vẫn cần' })
  const image = (
    await app.inject({
      method: 'POST',
      url: '/api/attachments?name=a.png',
      payload: png,
      headers: { 'content-type': 'image/png' },
    })
  ).json()
  const shown = `![a](/api/attachments/${image.id})`
  await send('PATCH', '/api/tasks/OLD-3', { description: shown })

  const report = (await send('GET', '/api/storage')).json()
  assert.ok(report.database > png.length)
  assert.deepEqual(report.images, { count: 1, bytes: png.length })
  assert.deepEqual(
    report.projects.map((p: { id: string; tasks: number; done: number }) => [p.id, p.tasks, p.done]),
    [
      ['OLD', 4, 3],
      ['NEW', 2, 2],
    ],
  )
  assert.equal(report.retentionDays, null)

  const count = async (query: string) => (await send('GET', '/api/storage/finished?' + query)).json().tasks
  assert.deepEqual(
    [await count('days=0'), await count('days=90'), await count('days=90&projectId=OLD'), await count('days=365')],
    [5, 3, 2, 1],
  )
  // Agents may look but not clear anything.
  assert.equal((await send('DELETE', '/api/storage/finished?days=0', undefined, 'claude')).statusCode, 403)
  assert.equal((await send('PATCH', '/api/storage', { retentionDays: 30 }, 'claude')).statusCode, 403)
  assert.equal((await send('PATCH', '/api/storage', { retentionDays: 3 })).statusCode, 400)
  assert.equal((await send('DELETE', '/api/storage/finished')).statusCode, 400)

  // The image no text shows any more goes along with the tasks.
  await send('PATCH', '/api/tasks/OLD-3', { description: '' })
  assert.equal((await send('DELETE', '/api/storage/finished?days=365&projectId=OLD')).json().tasks, 1)
  assert.equal((await send('GET', '/api/tasks/OLD-1')).statusCode, 404)
  assert.equal((await send('GET', '/api/attachments/' + image.id)).statusCode, 404)

  // Turned on, it clears at once what is due, leaves the rest, and keeps going after a restart.
  assert.equal((await send('PATCH', '/api/storage', { retentionDays: 180 })).json().retentionDays, 180)
  const ids = async () =>
    (await send('GET', '/api/tasks'))
      .json()
      .map((x: { id: string }) => x.id)
      .toSorted()
  assert.deepEqual(await ids(), ['NEW-1', 'OLD-2', 'OLD-3', 'OLD-4'])
  await fill('ANY', [task('E', 300)])
  assert.ok((await ids()).includes('ANY-1'))
  await app.close()
  app = open()
  assert.deepEqual(await ids(), ['NEW-1', 'OLD-2', 'OLD-3', 'OLD-4'])
  assert.equal((await send('PATCH', '/api/storage', { retentionDays: null })).json().retentionDays, null)
})
