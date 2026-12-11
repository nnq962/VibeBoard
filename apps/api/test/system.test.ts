import { strict as assert } from 'node:assert'
import { existsSync, mkdirSync, mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { setTimeout } from 'node:timers/promises'
import { buildApp } from '../src/app.ts'

const options = { database: ':memory:', seedDemo: false, serveWeb: false }

test('the system report tells how the board runs; run by hand it cannot be restarted or updated', async (t) => {
  const app = buildApp(options)
  t.after(() => app.close())
  await app.inject('/api/tasks/NONE')
  const report = (await app.inject('/api/system')).json()
  assert.equal(report.version, (await app.inject('/api/health')).json().version)
  assert.equal(report.service, false)
  assert.ok(report.requests.total >= 1)
  assert.equal(report.requests.errors, 0)
  assert.ok(report.samples[0].memory > 1024 * 1024)
  assert.equal(report.update.last, null)
  for (const url of ['/api/system/restart', '/api/system/update']) {
    const refused = await app.inject({ method: 'POST', url, headers: { 'x-actor': 'me' } })
    assert.equal(refused.statusCode, 409)
    assert.match(refused.json().error, /pnpm board install/)
  }
  // An Agent connecting is worth a line in the log, once.
  const beat = { sessionId: crypto.randomUUID(), client: 'x', cwd: '/work' }
  for (let i = 0; i < 2; i++)
    await app.inject({ method: 'POST', url: '/api/agents/heartbeat', payload: beat, headers: { 'x-actor': 'codex' } })
  const lines = (await app.inject('/api/system/logs')).json()
  assert.equal(lines.filter((l: { message: string }) => l.message === 'codex kết nối từ /work.').length, 1)
})

test('run in the background, the owner restarts and updates it, and the logs come from the files', async (t) => {
  const home = mkdtempSync(join(tmpdir(), 'vibeboard-'))
  const folder = join(home, 'data/app')
  mkdirSync(folder, { recursive: true })
  const at = '2026-12-11T01:02:03.000Z'
  writeFileSync(
    join(folder, 'board.log'),
    `${at} info Đã chạy\n${at} error GET /api/x: Error: hỏng\n    at y.ts:1\nnode:internal/z\n${at} info Lại chạy\nTypeError: sập\n    at q.ts:2\n`,
  )
  const last = {
    state: 'failed',
    commit: 'abc',
    subject: 'Sửa',
    startedAt: at,
    finishedAt: at,
    error: 'Không build được',
  }
  writeFileSync(join(folder, 'update.json'), JSON.stringify(last))
  const jobs: string[] = []
  let stopped = 0
  const app = buildApp({
    ...options,
    system: { service: true, home, launch: async (job) => void jobs.push(job), stop: () => void stopped++ },
  })
  t.after(() => app.close())
  const send = (method: 'POST' | 'PATCH', url: string, actor: string, payload?: object) =>
    app.inject({ method, url, payload, headers: { 'x-actor': actor } })

  assert.deepEqual((await app.inject('/api/system/logs?source=board')).json(), [
    { at, level: 'info', message: 'Đã chạy' },
    { at, level: 'error', message: 'GET /api/x: Error: hỏng\n    at y.ts:1\nnode:internal/z' },
    { at, level: 'info', message: 'Lại chạy' },
    { at: null, level: 'error', message: 'TypeError: sập\n    at q.ts:2' },
  ])
  assert.deepEqual((await app.inject('/api/system/logs?source=update')).json(), [])
  assert.equal((await app.inject('/api/system/logs?source=other')).statusCode, 400)
  assert.deepEqual((await app.inject('/api/system')).json().update.last, last)

  for (const [method, url, payload] of [
    ['POST', '/api/system/restart', undefined],
    ['POST', '/api/system/update', undefined],
    ['PATCH', '/api/system', { autoUpdate: false }],
  ] as const)
    assert.equal((await send(method, url, 'claude', payload)).statusCode, 403)

  assert.equal((await send('PATCH', '/api/system', 'me', { autoUpdate: false })).json().update.auto, false)
  assert.equal((await send('PATCH', '/api/system', 'me', { autoUpdate: true })).json().update.auto, true)
  assert.equal((await send('POST', '/api/system/update', 'me')).statusCode, 202)
  assert.deepEqual(jobs, ['updater'])
  assert.ok(existsSync(join(folder, 'update-requested')))
  assert.equal((await send('POST', '/api/system/restart', 'me')).statusCode, 202)
  await setTimeout(500)
  assert.equal(stopped, 1)
})
