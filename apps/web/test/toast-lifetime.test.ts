import assert from 'node:assert/strict'
import { test } from 'node:test'
import { chromium } from 'playwright'
import { buildApp } from '../../api/src/app.ts'

test('toast expiry counts time in other windows and reconciles the clock after a suspended tab wakes', async (t) => {
  const app = buildApp({ database: ':memory:' })
  const origin = await app.listen({ host: '127.0.0.1', port: 0 })
  t.after(() => app.close())
  const browser = await chromium.launch({ channel: 'chrome' })
  t.after(() => browser.close())
  const page = await browser.newPage({ reducedMotion: 'reduce' })
  // Headless Chrome normally keeps automation targets active. Deliver the same lifecycle events as the browser.
  await page.addInitScript(() => {
    document.hasFocus = () => document.documentElement.dataset.focused !== 'false'
    Object.defineProperty(document, 'hidden', { get: () => document.documentElement.dataset.hidden === 'true' })
  })
  await page.goto(origin + '/#VB')
  await page.clock.install()
  const toast = page.locator('[data-slot="toast"]')
  async function createTask(title: string) {
    await page.getByRole('button', { name: 'Thêm công việc' }).first().click()
    const form = page.getByRole('dialog', { name: 'Thêm công việc' })
    await form.getByRole('textbox', { name: 'Tiêu đề' }).fill(title)
    await form.getByRole('button', { name: 'Tạo công việc' }).click()
    await toast.getByText('Đã tạo công việc.').waitFor()
  }
  async function switchWindow(focused: boolean, hidden: boolean) {
    await page.evaluate(
      ({ focused, hidden }) => {
        document.documentElement.dataset.focused = String(focused)
        document.documentElement.dataset.hidden = String(hidden)
        window.dispatchEvent(new FocusEvent(focused ? 'focus' : 'blur'))
        document.dispatchEvent(new Event('visibilitychange'))
      },
      { focused, hidden },
    )
  }

  // Two seconds here, two seconds in another window: the toast has about one second left.
  await createTask('Toast từ biểu mẫu')
  await page.clock.fastForward(1800)
  await switchWindow(false, false)
  await page.clock.fastForward(1800)
  await switchWindow(true, false)
  assert.equal(await toast.isVisible(), true)
  await page.clock.fastForward(1600)
  await toast.waitFor({ state: 'detached', timeout: 1500 })

  // A reading pause is intentional; it ends when the user leaves the window.
  await createTask('Đọc thông báo')
  await toast.hover()
  await page.locator('[data-slot="toast-viewport"][data-expanded]').waitFor({ state: 'attached' })
  await page.clock.fastForward(6500)
  assert.equal(await toast.isVisible(), true)
  await switchWindow(false, true)
  await page.clock.fastForward(5200)
  await toast.waitFor({ state: 'detached', timeout: 1500 })

  await switchWindow(true, false)
  await page.mouse.move(1, 1)
  await createTask('Đọc thông báo bằng bàn phím')
  await page.keyboard.press('F6')
  await page.locator('[data-slot="toast-viewport"][data-expanded]').waitFor({ state: 'attached' })
  await page.clock.fastForward(6000)
  assert.equal(await toast.isVisible(), true)
  await page.getByRole('button', { name: 'Thêm công việc' }).first().focus()
  await page.locator('[data-slot="toast-viewport"][data-expanded]').waitFor({ state: 'detached' })
  await page.clock.fastForward(5200)
  await toast.waitFor({ state: 'detached', timeout: 1500 })

  // Wall time advances without a JS timer firing, as when a tab is frozen or the computer sleeps.
  await switchWindow(true, false)
  await page.mouse.move(1, 1)
  await createTask('Khôi phục sau khi ngủ')
  await switchWindow(false, true)
  await page.clock.setSystemTime((await page.evaluate(() => Date.now())) + 30000)
  await switchWindow(true, false)
  await toast.waitFor({ state: 'detached', timeout: 1500 })
})
