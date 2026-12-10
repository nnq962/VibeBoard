import assert from 'node:assert/strict'
import { test } from 'node:test'
import { chromium } from 'playwright'
import { buildApp } from '../../api/src/app.ts'

test('Agent updates survive navigation, pause in the background and resume once', async (t) => {
  const app = buildApp({ database: ':memory:' })
  const origin = await app.listen({ host: '127.0.0.1', port: 0 })
  t.after(() => app.close())
  const browser = await chromium.launch({ channel: 'chrome' })
  t.after(() => browser.close())
  async function send(method: 'POST' | 'PATCH', url: string, payload: object, actor = 'codex') {
    const response = await app.inject({ method, url: '/api' + url, payload, headers: { 'x-actor': actor } })
    assert.ok(response.statusCode < 300, response.body)
  }
  await send('POST', '/projects', { id: 'NOT', name: 'Test notifications' })
  await send('POST', '/projects/NOT/tasks', { title: 'Một công việc', status: 'in_progress' })
  await send('POST', '/tasks/NOT-1/comments', { body: 'Bình luận cũ' })

  const context = await browser.newContext({ reducedMotion: 'reduce' })
  const page = await context.newPage()
  // Model hidden/focused states explicitly: headless Chrome keeps automation targets visible.
  await context.addInitScript(() => {
    Object.defineProperty(document, 'hidden', { get: () => document.documentElement.dataset.hidden === 'true' })
    document.hasFocus = () => !document.hidden
    Object.defineProperty(window, 'Notification', {
      value: class extends EventTarget {
        static permission: NotificationPermission =
          localStorage.getItem('vibeboard-desktop-alerts') === 'on' ? 'granted' : 'default'
        static async requestPermission() {
          this.permission = 'granted'
          document.documentElement.dataset.prompted = 'true'
          return this.permission
        }
        constructor(title: string) {
          super()
          document.documentElement.dataset.desktopTitle = title
        }
      },
    })
  })
  await page.goto(origin + '/#review')
  const toggle = page.getByRole('button', { name: 'Báo ngoài tab' })
  await toggle.waitFor()
  assert.equal(await page.locator('[data-slot="toast"]').count(), 0)
  assert.equal(await page.locator('html').getAttribute('data-prompted'), null)
  await toggle.click()
  await page.waitForFunction(() => localStorage.getItem('vibeboard-desktop-alerts') === 'on')
  await page.getByRole('link', { name: 'Tài liệu API' }).click()
  await send('PATCH', '/tasks/NOT-1', { status: 'review' })
  await page.evaluate(() => window.dispatchEvent(new Event('focus')))
  const toast = page.locator('[data-slot="toast"]')
  await toast.getByText('NOT-1 đã gửi duyệt').waitFor()
  await toast.locator('[data-slot="toast-close"]').click()
  await toast.waitFor({ state: 'detached' })

  const other = await context.newPage()
  await other.goto(origin + '/#review')
  await other.getByRole('button', { name: 'Báo ngoài tab', pressed: true }).waitFor()

  await page.clock.install()
  for (const tab of [page, other]) {
    await tab.evaluate(() => {
      document.documentElement.dataset.hidden = 'true'
      document.dispatchEvent(new Event('visibilitychange'))
    })
  }
  let release!: () => void
  const nextPoll = new Promise<void>((resolve) => {
    release = resolve
  })
  await other.route('**/api/workspace', async (route) => {
    await nextPoll
    await route.continue()
  })
  const otherRead = other.waitForResponse('**/api/workspace')
  await send('POST', '/tasks/NOT-1/comments', { body: 'Cần xem lại' })
  await page.clock.fastForward(16000)
  await page.waitForFunction(() => document.documentElement.dataset.desktopTitle === 'NOT-1 có bình luận mới')
  release()
  await otherRead
  assert.equal(await other.locator('html').getAttribute('data-desktop-title'), null)
  assert.equal(await toast.count(), 0)
  await page.evaluate(() => {
    document.documentElement.dataset.hidden = 'false'
    document.dispatchEvent(new Event('visibilitychange'))
    window.dispatchEvent(new Event('focus'))
  })
  await toast.getByText('NOT-1 có bình luận mới').waitFor()
  await send('POST', '/tasks/NOT-1/comments', { body: 'Tôi đã đọc' }, 'me')
  const refresh = page.waitForResponse('**/api/workspace')
  await page.evaluate(() => window.dispatchEvent(new Event('focus')))
  await refresh
  assert.equal(await toast.count(), 1)
})

test('a blocked notification permission still catches a hand-off beyond the recent-event window', async (t) => {
  const app = buildApp({ database: ':memory:' })
  const origin = await app.listen({ host: '127.0.0.1', port: 0 })
  t.after(() => app.close())
  const browser = await chromium.launch({ channel: 'chrome' })
  t.after(() => browser.close())
  const page = await browser.newPage({ reducedMotion: 'reduce' })
  await page.addInitScript(() => {
    Object.defineProperty(document, 'hidden', { get: () => document.documentElement.dataset.hidden === 'true' })
    document.hasFocus = () => !document.hidden
    Object.defineProperty(window, 'Notification', {
      value: class {
        static permission = 'denied'
        constructor() {
          throw new Error('Permission denied')
        }
      },
    })
  })
  async function send(method: 'POST' | 'PATCH', url: string, payload: object, actor: string) {
    const result = await app.inject({ method, url: '/api' + url, payload, headers: { 'x-actor': actor } })
    assert.ok(result.statusCode < 300, result.body)
  }
  await send('POST', '/projects', { id: 'GAP', name: 'Ngoài tab' }, 'me')
  await send('POST', '/projects/GAP/tasks', { title: 'Kiểm tra bàn giao', status: 'in_progress' }, 'me')
  await page.goto(origin + '/#review')
  await page.getByRole('button', { name: 'Báo ngoài tab', pressed: false }).click()
  const toast = page.locator('[data-slot="toast"]')
  await toast.getByText('Thông báo chỉ hiện trong VibeBoard').waitFor()
  await toast.locator('[data-slot="toast-close"]').click()
  await toast.waitFor({ state: 'detached' })
  await page.evaluate(() => {
    document.documentElement.dataset.hidden = 'true'
    document.dispatchEvent(new Event('visibilitychange'))
  })
  await send('PATCH', '/tasks/GAP-1', { status: 'review' }, 'codex')
  for (let i = 0; i < 22; i++) {
    await send('POST', '/tasks/GAP-1/comments', { body: 'Bình luận ' + i }, 'me')
  }
  await page.evaluate(() => {
    document.documentElement.dataset.hidden = 'false'
    document.dispatchEvent(new Event('visibilitychange'))
  })
  await toast.getByText('GAP-1 đã gửi duyệt').waitFor()
})
