import assert from 'node:assert/strict'
import { test } from 'node:test'
import { chromium } from 'playwright'
import { buildApp } from '../../api/src/app.ts'

test('the toast shows remaining time, pauses away from the board and resumes from the same point', async (t) => {
  const app = buildApp({ database: ':memory:' })
  const origin = await app.listen({ host: '127.0.0.1', port: 0 })
  t.after(() => app.close())
  const browser = await chromium.launch({ channel: 'chrome' })
  t.after(() => browser.close())
  const context = await browser.newContext({ reducedMotion: 'reduce' })
  const other = await context.newPage()
  const page = await context.newPage()
  await page.goto(origin + '/#VB')
  await other.goto('about:blank')
  // Playwright emulates focus on every page. Turn that off to switch between real Chrome targets.
  for (const tab of [page, other]) {
    const session = await context.newCDPSession(tab)
    await session.send('Emulation.setFocusEmulationEnabled', { enabled: false })
  }
  await page.bringToFront()
  const toast = page.locator('[data-slot="toast"]')
  const bar = toast.locator('[data-animate-ui-toast-progress-bar]')
  async function createTask(title: string) {
    await page.getByRole('button', { name: 'Thêm công việc' }).first().click()
    const form = page.getByRole('dialog', { name: 'Thêm công việc' })
    await form.getByRole('textbox', { name: 'Tiêu đề' }).fill(title)
    await form.getByRole('button', { name: 'Tạo công việc' }).click()
    await toast.getByText('Đã tạo công việc.').waitFor()
  }
  async function waitForState(state: AnimationPlayState) {
    await page.waitForFunction(
      (expected) =>
        document.querySelector('[data-animate-ui-toast-progress-bar]')?.getAnimations()[0]?.playState === expected,
      state,
      { polling: 50 },
    )
  }
  const width = () => bar.evaluate((element) => element.getBoundingClientRect().width)

  await createTask('Toast từ biểu mẫu')
  await bar.waitFor()
  const startWidth = await width()
  assert.ok(startWidth > 100)
  assert.ok(await bar.evaluate((element) => element.getBoundingClientRect().height >= 2))
  // Switching views inside VibeBoard keeps the same running toast.
  await page.getByRole('link', { name: 'Tất cả công việc', exact: true }).click()
  await page.waitForFunction(() => {
    const el = document.querySelector('[data-animate-ui-toast-progress-bar]')
    return el && el.getBoundingClientRect().width < el.parentElement!.clientWidth * 0.8
  })

  await other.bringToFront()
  await waitForState('paused')
  const pausedWidth = await width()
  assert.ok(pausedWidth < startWidth)
  // Stay away for longer than the entire five-second lifetime.
  await new Promise((resolve) => setTimeout(resolve, 5200))
  assert.ok(Math.abs((await width()) - pausedWidth) < 2)
  await page.bringToFront()
  await waitForState('running')
  await page.waitForFunction((previous) => {
    const el = document.querySelector('[data-animate-ui-toast-progress-bar]')
    return el && el.getBoundingClientRect().width < previous * 0.5
  }, pausedWidth)
  await toast.waitFor({ state: 'detached', timeout: 5000 })

  await createTask('Đọc và đóng thông báo')
  await toast.hover()
  await waitForState('paused')
  await page.mouse.move(1, 1)
  await waitForState('running')
  await page.keyboard.press('F6')
  await waitForState('paused')
  await toast.locator('[data-slot="toast-close"]').click()
  await toast.waitFor({ state: 'detached' })
})
