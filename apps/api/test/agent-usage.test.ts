import assert from 'node:assert/strict'
import { mkdtemp, rm, utimes, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import type { AgentUsage } from '@vibeboard/contracts'
import { buildApp } from '../src/app.ts'
import { readAgyLimits, readCodexLimits } from '../src/usage/cli.ts'
import { createUsageReader, readClaudeSnapshot } from '../src/usage/index.ts'
import { antigravityWindows, claudeWindows, codexWindows } from '../src/usage/windows.ts'

test('quota readers are inaccessible from an unrelated site', async t => {
  const app = buildApp({ database: ':memory:', seedDemo: false, serveWeb: false })
  t.after(() => app.close())
  const result = await app.inject({ url: '/api/agent-usage', headers: { 'sec-fetch-site': 'cross-site' } })
  assert.equal(result.statusCode, 403)
})

test('Codex prefers per-limit windows, preserves exhausted quotas and projects only usage fields', () => {
  const primary = { usedPercent: 100, windowDurationMins: 300, resetsAt: 1800000000 }
  const legacy = { primary, secondary: null }
  const one = codexWindows({ rateLimits: legacy })
  assert.deepEqual(one, [{ label: '5 giờ', remaining: 0, unit: 'percent', resetsAt: '2027-01-15T08:00:00.000Z' }])
  assert.deepEqual(codexWindows({ rateLimitsByLimitId: {}, rateLimits: legacy }), one)
  const windows = codexWindows({ rateLimits: legacy, rateLimitsByLimitId: {
    codex: { primary: { usedPercent: 0, windowDurationMins: 10080 }, credits: { balance: 'private' } },
    fast: { limitName: 'Fast', primary, secondary: { usedPercent: null } },
  } })
  assert.deepEqual(windows, [{ label: '7 ngày', remaining: 100, unit: 'percent', resetsAt: null }, { ...one[0], label: 'Fast · 5 giờ' }])
  assert.deepEqual(codexWindows({ rateLimits: { primary: { usedPercent: 101 } } }), [])
})

test('Antigravity reads quota buckets independently from response tokens and preserves counts', () => {
  const payload = { command: { name: 'usage', data: { groups: [{ name: 'Gemini Models', buckets: [
    { name: 'Week', window: 'weekly', remaining_fraction: 0 },
    { name: 'Credits', remaining_amount: 12.5 },
    { name: 'Unknown', remaining_fraction: null }, { name: 'Disabled', remaining_fraction: 1, disabled: true },
  ] }] } }, usage: { total_tokens: 7500 }, conversation_id: 'private' }
  assert.deepEqual(antigravityWindows(payload), [
    { label: 'Gemini · Tuần', remaining: 0, unit: 'percent', resetsAt: null },
    { label: 'Gemini · Credits', remaining: 12.5, unit: 'count', resetsAt: null },
  ])
  assert.deepEqual(antigravityWindows({ usage: payload.usage }), [])
})

test('Claude attributes the snapshot to the file write time and retires each expired window', async t => {
  const dir = await mkdtemp(join(tmpdir(), 'vibeboard-claude-test-'))
  t.after(() => rm(dir, { recursive: true, force: true }))
  const path = join(dir, 'rate-limits.json')
  const time = 1800000000
  assert.equal(await readClaudeSnapshot(path), null)
  assert.deepEqual(claudeWindows({ five_hour: { used_percentage: null }, session_tokens: 5 }), [])
  await writeFile(path, JSON.stringify({ five_hour: { used_percentage: 100, resets_at: time + 1800 },
    seven_day: { used_percentage: 18, resets_at: time + 86400 }, session_id: 'private' }))
  await utimes(path, time, time)
  const fresh = await readClaudeSnapshot(path, (time + 15) * 1000)
  assert.equal(fresh?.observedAt, new Date(time * 1000).toISOString())
  assert.equal(fresh?.status, 'snapshot')
  assert.equal(fresh?.windows[0].remaining, 0)
  const old = await readClaudeSnapshot(path, (time + 3600) * 1000)
  assert.equal(old?.status, 'stale')
  assert.deepEqual(old?.windows.map(w => w.label), ['7 ngày'])
  assert.equal(await readClaudeSnapshot(path, (time + 86400) * 1000), null)
})

test('concurrent opens share a provider read, cache expires on reset, manual reads are bounded', async () => {
  let time = 1800000000000
  const resetsAt = new Date(time + 2000).toISOString()
  let reads = 0
  const reader = createUsageReader(async (): Promise<AgentUsage[]> => {
    reads++
    return [{ id: 'codex', status: 'live', observedAt: new Date(time).toISOString(), detail: null,
      windows: [{ label: '5 giờ', remaining: 36, unit: 'percent', resetsAt }] }]
  }, () => time)
  await Promise.all([reader(), reader(true), reader()])
  time += 1000
  await reader(true)
  assert.equal(reads, 1)
  time += 1000
  await reader()
  assert.equal(reads, 2)
  time += 6000
  await reader()
  await reader(true)
  await reader(true)
  assert.equal(reads, 3)
  time += 60_000
  await reader()
  assert.equal(reads, 4)
})

test('Codex reads through initialization on stdio, Antigravity requires the native usage subcommand', { skip: process.platform === 'win32' }, async t => {
  const dir = await mkdtemp(join(tmpdir(), 'vibeboard-native-test-'))
  t.after(() => rm(dir, { recursive: true, force: true }))
  const cli = join(dir, 'test cli')
  await writeFile(cli, `#!/usr/bin/env node
const lines = require('node:readline').createInterface({ input: process.stdin })
const expected = ['initialize', 'initialized', 'account/rateLimits/read']
lines.on('line', line => {
  const m = JSON.parse(line)
  if (m.method !== expected.shift()) return process.exit(1)
  if (m.id) console.log(JSON.stringify({ id: m.id, result: m.id === 1 ? {} : { rateLimits: { primary: { usedPercent: 28 } } } }))
})
`, { mode: 0o700 })
  assert.equal(codexWindows(await readCodexLimits(cli))[0].remaining, 72)
  await writeFile(cli, '#!/usr/bin/env node\nconsole.log(process.argv[2] === "--help" ? "Old launcher" : "{}")')
  await assert.rejects(readAgyLimits(cli), /Usage command unavailable/)
})
