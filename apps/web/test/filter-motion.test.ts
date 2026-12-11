import assert from 'node:assert/strict'
import { after, before, test } from 'node:test'
import { chromium, type Browser, type Page } from 'playwright'
import { buildApp } from '../../api/src/app.ts'

const app = buildApp({ database: ':memory:', seedDemo: false })
let browser: Browser
let origin: string

before(async () => {
  origin = await app.listen({ host: '127.0.0.1', port: 0 })
  browser = await chromium.launch({ channel: 'chrome' })
  await app.inject({ method: 'POST', url: '/api/projects', payload: { id: 'MOVE', name: 'Chuyển động' } })
  await app.inject({
    method: 'POST',
    url: '/api/projects/MOVE/tasks',
    payload: { title: 'Công việc kiểm tra chuyển động', assignee: 'agent', priority: 'high' },
  })
})
after(async () => {
  await browser?.close()
  await app.close()
})

/** Sample actual board positions, including the last frame when the filter row unmounts. */
async function trace(page: Page, action: () => Promise<unknown>) {
  // Control frame time so a busy machine cannot skip the whole 350ms transition.
  await page.clock.pauseAt(await page.evaluate(() => Date.now() + 100))
  await page.evaluate(() => {
    const positions: number[] = []
    const state = { stop: false, promise: Promise.resolve(positions) }
    state.promise = new Promise((resolve) => {
      function frame() {
        positions.push(document.querySelector('.board-grid')!.getBoundingClientRect().top)
        if (!state.stop) requestAnimationFrame(frame)
        else resolve(positions)
      }
      frame()
    })
    ;(window as Window & { boardMotion?: typeof state }).boardMotion = state
  })
  await action()
  await page.clock.runFor(500)
  const result = page.evaluate(() => {
    const state = (window as Window & { boardMotion?: { stop: boolean; promise: Promise<number[]> } }).boardMotion!
    state.stop = true
    return state.promise
  })
  await page.clock.runFor(32)
  await page.clock.resume()
  return result
}

function smooth(positions: number[], direction: 'down' | 'up') {
  const start = positions[0]!,
    end = positions.at(-1)!
  const distance = Math.abs(end - start)
  assert.ok(distance > 20, 'filter slot changes the board position')
  assert.ok(direction === 'down' ? end > start : end < start)
  const intermediate = positions.filter((y) => y > Math.min(start, end) + 0.5 && y < Math.max(start, end) - 0.5)
  assert.ok(intermediate.length > 0, 'the board travels through intermediate frames: ' + JSON.stringify(positions))
  for (let i = 1; i < positions.length; i++) {
    const step = positions[i]! - positions[i - 1]!
    assert.ok(Math.abs(step) < distance * 0.95, 'no one-frame jump, including the end of the exit')
    assert.ok(direction === 'down' ? step >= -1 : step <= 1, 'the board does not overshoot')
  }
}

test('filter slot pushes Kanban smoothly on enter, exit and wrapped row changes', async (t) => {
  for (const width of [320, 1280]) {
    const page = await browser.newPage({ viewport: { width, height: 900 }, reducedMotion: 'no-preference' })
    t.after(() => page.close())
    await page.clock.install()
    await page.goto(origin + '/#MOVE')
    await page.locator('.board-grid').waitFor()
    await page.evaluate(() => document.fonts.ready)
    await page.waitForTimeout(400)
    const search = page.getByRole('searchbox', { name: 'Tìm công việc' })
    const baseline = (await page.locator('.board-grid').boundingBox())!.y
    smooth(await trace(page, () => search.fill('Công việc')), 'down')
    const chips = page.getByRole('group', { name: 'Điều kiện đang lọc' })
    smooth(await trace(page, () => chips.getByRole('button', { name: 'Xóa tất cả', exact: true }).press('Enter')), 'up')
    assert.equal(await search.evaluate((el) => el === document.activeElement), true)
    assert.ok(Math.abs((await page.locator('.board-grid').boundingBox())!.y - baseline) < 1)
    assert.equal(await page.getByRole('button', { name: /^Bỏ lọc/ }).count(), 0)

    if (width === 320) {
      await page.getByRole('button', { name: 'Bộ lọc', exact: true }).click()
      await page.getByRole('combobox', { name: 'Phụ trách', exact: true }).click()
      await page.getByRole('option', { name: 'Agent', exact: true }).click()
      await page.getByRole('combobox', { name: 'Ưu tiên', exact: true }).click()
      await page.getByRole('option', { name: 'Cao', exact: true }).click()
      await page.getByRole('button', { name: 'Xong', exact: true }).click()
      await page.waitForTimeout(400)
      smooth(await trace(page, () => search.fill('Công việc kiểm tra chuyển động')), 'down')
      assert.equal(await chips.evaluate((el) => el.scrollWidth <= el.clientWidth), true)
      smooth(await trace(page, () => chips.getByRole('button', { name: /^Bỏ lọc Tìm:/ }).press('Enter')), 'up')
      await chips.getByRole('button', { name: 'Xóa tất cả', exact: true }).press('Enter')
      await page.waitForTimeout(400)
    }

    const interrupted = await trace(page, async () => {
      await search.fill('Công việc')
      await page.clock.runFor(60)
      await search.fill('')
      await page.clock.runFor(60)
      await search.fill('Công việc')
    })
    assert.ok(interrupted.at(-1)! > baseline + 20)
    assert.equal(await chips.count(), 1)
    assert.equal(await chips.getAttribute('inert'), null)
    assert.equal(await chips.getByRole('button', { name: 'Xóa tất cả', exact: true }).isEnabled(), true)
    await chips.getByRole('button', { name: 'Xóa tất cả', exact: true }).click()
    await page.waitForTimeout(400)
    assert.ok(Math.abs((await page.locator('.board-grid').boundingBox())!.y - baseline) < 1)
  }
})

test('reduced motion changes filter height immediately and removes exiting controls from focus', async (t) => {
  const page = await browser.newPage({ viewport: { width: 320, height: 900 }, reducedMotion: 'reduce' })
  t.after(() => page.close())
  await page.clock.install()
  await page.goto(origin + '/#MOVE')
  await page.locator('.board-grid').waitFor()
  await page.evaluate(() => document.fonts.ready)
  const search = page.getByRole('searchbox', { name: 'Tìm công việc' })
  for (const value of ['Công việc', '']) {
    const positions = await trace(page, () => search.fill(value))
    const start = positions[0]!,
      end = positions.at(-1)!
    assert.ok(Math.abs(start - end) > 20)
    assert.ok(
      positions.every((y) => Math.abs(y - start) < 1 || Math.abs(y - end) < 1),
      'no animated travel: ' + JSON.stringify([...new Set(positions)]),
    )
  }
  assert.equal(await page.getByRole('button', { name: /^Bỏ lọc/ }).count(), 0)
  assert.equal(await search.evaluate((el) => el === document.activeElement), true)
})
