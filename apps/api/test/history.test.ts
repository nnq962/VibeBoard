import { strict as assert } from 'node:assert'
import { test } from 'node:test'
import { buildApp } from '../src/app.ts'

test('milestone, label, due date and verify changes bump the version and land in the history by name', async (t) => {
  const app = buildApp({ database: ':memory:', seedDemo: false, serveWeb: false })
  t.after(() => app.close())
  const send = (method: 'POST' | 'PATCH' | 'DELETE', url: string, payload?: object, actor = 'me') =>
    app.inject({ method, url, payload, headers: { 'x-actor': actor } })
  await send('POST', '/api/projects', { id: 'HIS', name: 'Lịch sử' })
  for (const name of ['1.0', '1.1']) await send('POST', '/api/projects/HIS/milestones', { name })
  for (const name of ['ui', 'bug']) await send('POST', '/api/projects/HIS/labels', { name })
  await send('POST', '/api/projects/HIS/tasks', { title: 'Theo dõi', milestone: '1.0', labels: ['ui'] })

  const steps: [object, number][] = [
    [{ milestone: '1.1', labels: ['UI', 'bug'], expectedVersion: 1 }, 2],
    [{ dueDate: '2026-12-24', verify: 'Mở trang › kiểm tra', expectedVersion: 2 }, 3],
    [{ milestone: null, labels: [], dueDate: null, expectedVersion: 3 }, 4],
  ]
  for (const [change, version] of steps) {
    const response = await send('PATCH', '/api/tasks/HIS-1', change, 'codex')
    assert.equal(response.json().version, version)
  }
  // A stale version is refused for the new fields as for any other.
  const stale = await send('PATCH', '/api/tasks/HIS-1', { milestone: '1.0', expectedVersion: 3 })
  assert.equal(stale.statusCode, 409)
  assert.equal((await send('PATCH', '/api/tasks/HIS-1', { labels: ['bug'], expectedVersion: 2 })).statusCode, 409)

  const events = (await app.inject('/api/tasks/HIS-1/events')).json()
  assert.deepEqual(
    events.slice(1).map((e: { actor: string; changes: object[] }) => [e.actor, e.changes]),
    [
      [
        'codex',
        [
          { field: 'milestone', from: '1.0', to: '1.1' },
          { field: 'labels', from: 'ui', to: 'bug, ui' },
        ],
      ],
      ['codex', [{ field: 'verify' }, { field: 'dueDate', from: '', to: '2026-12-24' }]],
      [
        'codex',
        [
          { field: 'milestone', from: '1.1', to: '' },
          { field: 'labels', from: 'bug, ui', to: '' },
          { field: 'dueDate', from: '2026-12-24', to: '' },
        ],
      ],
    ],
  )

  // History keeps the names a milestone or label had at the time, even after a rename.
  const milestones = (await app.inject('/api/projects/HIS/milestones')).json()
  await send('PATCH', `/api/milestones/${milestones[1].id}`, { name: '2.0' })
  const kept = (await app.inject('/api/tasks/HIS-1/events')).json()[1].changes[0]
  assert.deepEqual(kept, { field: 'milestone', from: '1.0', to: '1.1' })

  // Setting the same labels in another case or order is no change.
  await send('PATCH', '/api/tasks/HIS-1', { labels: ['ui', 'bug'] })
  await send('PATCH', '/api/tasks/HIS-1', { labels: ['BUG', 'UI'] })
  const last = (await app.inject('/api/tasks/HIS-1/events')).json().at(-1)
  assert.deepEqual(last.changes, [{ field: 'labels', from: '', to: 'bug, ui' }])
})
