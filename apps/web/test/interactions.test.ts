import assert from 'node:assert/strict'
import { after, before, test } from 'node:test'
import { chromium, type Browser } from 'playwright'
import { buildApp } from '../../api/src/app.ts'
import type { AgentUsageReport } from '@vibeboard/contracts'

const app = buildApp({ database: ':memory:' })
let browser: Browser
let origin: string

before(async () => {
  origin = await app.listen({ host: '127.0.0.1', port: 0 })
  browser = await chromium.launch({ channel: 'chrome' })
})

after(async () => {
  await browser?.close()
  await app.close()
})

test('usage opens on demand, keeps zero distinct from missing data and recovers from a refresh error', async t => {
  const page = await browser.newPage({ reducedMotion: 'reduce' })
  t.after(() => page.close())
  const checkedAt = new Date().toISOString()
  const report: AgentUsageReport = { checkedAt, agents: [
    { id: 'codex', status: 'live', observedAt: checkedAt, detail: null,
      windows: [{ label: '5 giờ', unit: 'percent', remaining: 0, resetsAt: null }] },
    { id: 'gemini', status: 'manual', observedAt: null, windows: [], detail: 'Chạy /stats model.' },
  ] }
  const calls: string[] = []
  await page.route('**/api/agent-usage*', route => {
    calls.push(new URL(route.request().url()).search)
    return calls.length === 2 ? route.abort() : route.fulfill({ json: report })
  })
  await page.goto(origin)
  const trigger = page.getByRole('button', { name: 'Hạn mức Agent' })
  await trigger.waitFor()
  assert.equal(calls.length, 0)
  await trigger.press('Enter')
  const panel = page.getByRole('dialog', { name: 'Hạn mức Agent' })
  const balance = panel.getByRole('progressbar', { name: '5 giờ còn lại' })
  await balance.waitFor()
  assert.equal(await balance.getAttribute('aria-valuenow'), '0')
  assert.equal(await panel.getByRole('region', { name: 'Gemini CLI' }).getByRole('progressbar').count(), 0)
  const refresh = panel.getByRole('button', { name: 'Làm mới' })
  await refresh.click()
  await panel.getByRole('alert').waitFor()
  await panel.getByText('Số liệu cũ').waitFor()
  await refresh.click()
  await panel.getByRole('alert').waitFor({ state: 'hidden' })
  assert.deepEqual(calls, ['', '?refresh=1', '?refresh=1'])
  await page.keyboard.press('Escape')
  await panel.waitFor({ state: 'hidden' })
  await page.waitForFunction(() => document.activeElement?.getAttribute('aria-label') === 'Hạn mức Agent')
})

test('the first click on Create reports both missing project fields, even near the button edge', async (t) => {
  const page = await browser.newPage({ viewport: { width: 1280, height: 850 }, reducedMotion: 'reduce' })
  t.after(() => page.close())
  await page.goto(origin)
  await page.getByRole('button', { name: 'Thêm dự án', exact: true }).click()
  const dialog = page.getByRole('dialog', { name: 'Tạo dự án' })
  const name = dialog.getByRole('textbox', { name: 'Tên dự án' })
  const code = dialog.getByRole('textbox', { name: 'Mã dự án' })
  const save = dialog.getByRole('button', { name: 'Tạo dự án' })
  await name.focus()
  assert.equal(await dialog.getByRole('alert').count(), 0)

  // Leaving the name field used to move the submit button between pointerdown and pointerup.
  await save.click({ position: { x: 12, y: 3 }, delay: 100 })
  await dialog.getByText('Nhập mã dự án.', { exact: true }).waitFor()
  assert.deepEqual(await dialog.getByRole('alert').allTextContents(), ['Nhập tên dự án.', 'Nhập mã dự án.'])
  assert.equal(await name.getAttribute('aria-invalid'), 'true')
  assert.equal(await code.getAttribute('aria-invalid'), 'true')
  assert(await name.evaluate(input => input === document.activeElement))

  await name.fill('Dự án mới')
  assert.equal(await code.inputValue(), 'DAM')
  assert.equal(await dialog.getByRole('alert').count(), 0)
})

test('priority header cycles through both ranked directions and restores the original order', async (t) => {
  const page = await browser.newPage()
  t.after(() => page.close())
  await page.goto(origin + '/#VB')
  await page.getByRole('tab', { name: 'Danh sách' }).click()
  const table = page.getByRole('table', { name: 'Danh sách công việc' })
  const header = table.getByRole('columnheader', { name: 'Ưu tiên' })
  const sort = header.getByRole('button', { name: 'Ưu tiên' })
  const rows = table.locator('tbody tr')
  await rows.first().waitFor()
  const initial = await rows.allTextContents()
  const levels = () => rows.locator('[data-priority]').evaluateAll(badges => badges.map(badge => badge.textContent))
  const initialLevels = await levels()
  const highFirst = ['Cao', 'Thường', 'Thấp']
  const expected = (order: string[]) => order.flatMap(level => initialLevels.filter(value => value === level))

  await sort.press('Enter')
  assert.equal(await header.getAttribute('aria-sort'), 'descending')
  assert.deepEqual(await levels(), expected(highFirst))
  await sort.press('Space')
  assert.equal(await header.getAttribute('aria-sort'), 'ascending')
  assert.deepEqual(await levels(), expected(highFirst.toReversed()))
  await sort.click()
  assert.equal(await header.getAttribute('aria-sort'), null)
  assert.deepEqual(await rows.allTextContents(), initial)
})

test('theme follows the system until toggled, persists before first render, and syncs between tabs', async (t) => {
  const context = await browser.newContext({ colorScheme: 'light', reducedMotion: 'reduce' })
  t.after(() => context.close())
  const page = await context.newPage()
  await page.goto(origin)
  const toggle = page.getByRole('button', { name: 'Giao diện tối' })
  await toggle.waitFor()
  assert.equal(await toggle.getAttribute('aria-pressed'), 'false')

  await page.emulateMedia({ colorScheme: 'dark' })
  await page.locator('html.dark').waitFor()
  await toggle.press('Space')
  await page.locator('html.light').waitFor()
  await page.reload()
  await toggle.waitFor()
  assert.equal(await toggle.getAttribute('aria-pressed'), 'false')
  assert.equal(await page.locator('html').evaluate(root => root.style.colorScheme), 'light')

  const other = await context.newPage()
  await other.goto(origin)
  await toggle.press('Enter')
  await other.getByRole('button', { name: 'Giao diện tối', pressed: true }).waitFor()
  await other.route('**/assets/*.js', route => route.abort())
  await other.reload()
  assert.equal(await other.locator('#root').innerHTML(), '')
  assert(await other.locator('html').evaluate(root => root.classList.contains('dark')))
  assert.equal(await other.locator('meta[name="theme-color"]').getAttribute('content'), '#0a0a0a')
})
