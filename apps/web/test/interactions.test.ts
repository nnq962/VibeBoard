import assert from 'node:assert/strict'
import { mkdtemp } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { after, before, test } from 'node:test'
import { chromium, type Browser, type Locator, type Page } from 'playwright'
import { buildApp } from '../../api/src/app.ts'
import { findClippedControls } from './clipping.ts'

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

/** Where a mouse picks a card up: a plain spot in its bottom right corner, clear of the title button. */
async function grip(card: Locator) {
  const box = await card.boundingBox()
  return box && { x: box.x + box.width - 14, y: box.y + box.height - 14, width: 0, height: 0 }
}

async function dragToLane(page: Page, id: string, target: string) {
  const card = page.locator('[data-task="' + id + '"]')
  await card.hover()
  const handle = await grip(card)
  const lane = page.locator('[data-lane="' + target + '"]')
  const dest = await lane.boundingBox()
  assert(handle && dest)
  const x = handle.x + handle.width / 2,
    y = handle.y + handle.height / 2
  await page.mouse.move(x, y)
  await page.mouse.down()
  await page.mouse.move(x + 18, y, { steps: 4 })
  await page.locator('[data-dnd-dragging]').waitFor()
  await page.mouse.move(dest.x + dest.width / 2, dest.y + 80, { steps: 16 })
  await page.locator('[data-lane="' + target + '"][data-over="true"]').waitFor()
  await page.mouse.up()
}

test('a Kanban drop lands immediately, survives a poll, and rolls back on a rejected move', async (t) => {
  await app.inject({ method: 'POST', url: '/api/projects', payload: { id: 'DRAG', name: 'Kéo thả' } })
  const task = (
    await app.inject({ method: 'POST', url: '/api/projects/DRAG/tasks', payload: { title: 'Kiểm tra vị trí thả' } })
  ).json()
  t.after(() => app.inject({ method: 'DELETE', url: '/api/projects/DRAG' }))
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } })
  t.after(() => page.close())
  let respond!: () => void
  const waiting = new Promise<void>((resolve) => {
    respond = resolve
  })
  t.after(() => respond())
  let reject = false
  await page.route('**/api/tasks/' + task.id, async (route) => {
    if (reject) return route.fulfill({ status: 409, json: { error: 'Công việc đã được cập nhật.' } })
    await waiting
    return route.continue()
  })
  await page.goto(origin + '/#DRAG')
  await dragToLane(page, task.id, 'in_progress')
  const landed = page.locator('[data-lane="in_progress"] [data-task="' + task.id + '"]')
  await landed.waitFor()
  assert.equal(await landed.getAttribute('aria-busy'), 'true')
  const poll = page.waitForResponse((response) => response.url().endsWith('/api/workspace'))
  await page.evaluate(() => window.dispatchEvent(new Event('focus')))
  await poll
  // The card slides from the drop point into its slot; measure once it has settled.
  await landed.evaluate((el) =>
    Promise.all((el.closest('[data-card-slot]') ?? el).getAnimations().map((animation) => animation.finished)),
  )
  const bounds = await landed.boundingBox()
  const column = await page.locator('[data-lane="in_progress"]').boundingBox()
  assert(bounds && column && bounds.x >= column.x && bounds.y >= column.y && bounds.width > column.width * 0.8)
  assert.equal(await page.locator('[data-dnd-dropping]').count(), 0)
  respond()
  await page.locator('[data-slot="toast"][data-type="success"]').waitFor()
  assert.equal((await app.inject('/api/tasks/' + task.id)).json().status, 'in_progress')

  reject = true
  await dragToLane(page, task.id, 'review')
  const error = page.locator('[data-slot="toast"][data-type="error"]')
  await error.getByText('Công việc đã được cập nhật.').waitFor()
  assert.equal(await landed.isVisible(), true)
  assert.equal(await page.locator('[data-task="' + task.id + '"]').count(), 1)
  await page.getByRole('alert').filter({ hasText: 'Công việc đã được cập nhật.' }).waitFor({ state: 'attached' })
  await error.hover()
  await error.locator('[data-slot="toast-close"][aria-label="Đóng thông báo"]').click()
  await error.waitFor({ state: 'hidden' })
})

test('long connection and form errors wrap at 320px and retry and save remain reachable', async (t) => {
  const page = await browser.newPage({
    viewport: { width: 320, height: 568 },
    colorScheme: 'dark',
    reducedMotion: 'reduce',
  })
  t.after(() => page.close())
  const error = 'Chưa thể cập nhật ' + 'X'.repeat(150)
  const failure = { status: 503, json: { error } }
  await page.route('**/api/workspace', (route) => route.fulfill(failure), { times: 1 })
  await page.goto(origin + '/#VB')
  const banner = page.getByRole('alert').filter({ hasText: error })
  await banner.waitFor()
  const message = await banner.getByText(error, { exact: true }).boundingBox()
  const retry = banner.getByRole('button', { name: 'Thử lại' })
  const button = await retry.boundingBox()
  assert(message && button && message.x + message.width <= 320 && button.y >= message.y + message.height)
  await retry.click()
  await banner.waitFor({ state: 'hidden' })
  await page.getByRole('button', { name: 'Bật/tắt thanh bên' }).click()
  await page.getByRole('button', { name: 'Thêm dự án' }).click()
  const dialog = page.getByRole('dialog', { name: 'Tạo dự án' })
  const save = dialog.getByRole('button', { name: 'Tạo dự án' })
  await save.click()
  await dialog.getByText('Nhập mã dự án.', { exact: true }).waitFor()
  assert.equal(await dialog.getByRole('alert').count(), 2)
  await dialog.getByRole('textbox', { name: 'Tên dự án' }).fill('Chạy thử')
  await page.route('**/api/projects', (route) => route.fulfill(failure))
  await save.click()
  const alert = dialog.getByRole('alert').filter({ hasText: error })
  await alert.waitFor()
  assert(await alert.evaluate((el) => el === document.activeElement && el.scrollWidth <= el.clientWidth + 1))
  const box = await alert.boundingBox(),
    footer = await save.boundingBox()
  assert(box && footer && box.y >= 0 && box.y + box.height <= footer.y && footer.y + footer.height <= 568)
  assert.equal(await dialog.getByRole('textbox', { name: 'Tên dự án' }).inputValue(), 'Chạy thử')
})

test('a failed delete keeps its message and both confirmation actions reachable at 320px', async (t) => {
  const path = '/api/projects/DEL'
  await app.inject({ method: 'POST', url: '/api/projects', payload: { id: 'DEL', name: 'Dự án cần xóa' } })
  t.after(() => app.inject({ method: 'DELETE', url: path }))
  const page = await browser.newPage({ viewport: { width: 320, height: 568 }, reducedMotion: 'reduce' })
  t.after(() => page.close())
  await page.goto(origin + '/#DEL')
  await page.getByRole('button', { name: 'Cài đặt dự án' }).click()
  const editor = page.getByRole('dialog', { name: 'Cài đặt dự án' })
  const remove = editor.getByRole('button', { name: 'Xóa dự án' })
  const dialog = page.getByRole('alertdialog', { name: 'Xóa dự án' })
  const cancel = dialog.getByRole('button', { name: 'Giữ lại' })
  const confirm = dialog.getByRole('button', { name: 'Xác nhận xóa' })
  await remove.click()
  await page.waitForFunction(() => document.activeElement?.textContent === 'Giữ lại')
  await cancel.press('Escape')
  await dialog.waitFor({ state: 'hidden' })
  assert.equal(await editor.isVisible(), true)
  await remove.click()
  await page.route(
    '**' + path,
    (route) => route.fulfill({ status: 503, json: { error: 'Máy chủ đang bận. '.repeat(90) } }),
    { times: 1 },
  )
  await confirm.click()
  const error = dialog.getByRole('alert')
  await error.waitFor()
  assert(
    await error.evaluate(
      (el) => el === document.activeElement && el.scrollWidth <= el.clientWidth && el.scrollHeight > el.clientHeight,
    ),
  )
  const box = await error.boundingBox()
  for (const action of [confirm, cancel]) {
    const bounds = await action.boundingBox()
    assert(box && bounds && bounds.y >= box.y + box.height - 1 && bounds.y + bounds.height <= 568)
  }
  assert.equal((await app.inject(path)).statusCode, 200)
  await confirm.click()
  await page.locator('[data-slot="toast"]').getByText('Đã xóa dự án.').waitFor()
  assert.equal((await app.inject(path)).statusCode, 404)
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
  assert(await name.evaluate((input) => input === document.activeElement))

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
  const levels = () => rows.locator('[data-priority]').evaluateAll((badges) => badges.map((badge) => badge.textContent))
  assert.equal(await rows.locator('[data-priority] svg').count(), 0)
  const marks = rows.locator('[data-priority] [data-priority-dot]')
  assert.equal(await marks.count(), await rows.locator('[data-priority]').count())
  assert(
    await marks.evaluateAll((elements) =>
      elements.every((el) => el.getAttribute('data-priority-dot') === el.parentElement?.getAttribute('data-priority')),
    ),
  )
  const initialLevels = await levels()
  const highFirst = ['Cao', 'Thường', 'Thấp']
  const expected = (order: string[]) => order.flatMap((level) => initialLevels.filter((value) => value === level))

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
  await toggle.locator('[data-motion-icon="sun"] svg').waitFor()

  await page.emulateMedia({ colorScheme: 'dark' })
  await page.locator('html.dark').waitFor()
  await toggle.locator('[data-motion-icon="moon"] svg').waitFor()
  await toggle.press('Space')
  await page.locator('html.light').waitFor()
  await page.reload()
  await toggle.waitFor()
  assert.equal(await toggle.getAttribute('aria-pressed'), 'false')
  assert.equal(await page.locator('html').evaluate((root) => root.style.colorScheme), 'light')

  const other = await context.newPage()
  await other.goto(origin)
  await toggle.press('Enter')
  await other.getByRole('button', { name: 'Giao diện tối', pressed: true }).waitFor()
  // The weather icons animate after a switch, and stop immediately if motion is reduced.
  await page.bringToFront()
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await toggle.press('Space')
  const sun = toggle.locator('[data-motion-icon="sun"]')
  await sun.locator('svg').waitFor()
  const sampleFrames = () =>
    sun.evaluate(async (element) => {
      const frames = new Set<string>()
      for (let frame = 0; frame < 12; frame++) {
        await new Promise(requestAnimationFrame)
        frames.add(element.innerHTML)
      }
      return frames.size
    })
  assert.ok((await sampleFrames()) > 1, 'the sun plays after switching to light')
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await sun.evaluate(() => new Promise(requestAnimationFrame))
  assert.equal(await sampleFrames(), 1, 'reduced motion freezes the icon')
  await toggle.press('Space')
  await other.getByRole('button', { name: 'Giao diện tối', pressed: true }).waitFor()
  await other.route('**/assets/*.js', (route) => route.abort())
  await other.reload()
  assert.equal(await other.locator('#root').innerHTML(), '')
  assert(await other.locator('html').evaluate((root) => root.classList.contains('dark')))
  assert.equal(await other.locator('meta[name="theme-color"]').getAttribute('content'), '#0a0a0a')
})

test('the owner reads the Agent hand-off and sends it back with a reason at 320px', async (t) => {
  const send = (method: 'POST' | 'PATCH', url: string, payload: object) =>
    app.inject({ method, url, payload, headers: { 'x-actor': 'codex' } })
  await app.inject({ method: 'POST', url: '/api/projects', payload: { id: 'BACK', name: 'Trả lại' } })
  t.after(() => app.inject({ method: 'DELETE', url: '/api/projects/BACK' }))
  await send('POST', '/api/projects/BACK/tasks', {
    title: 'Sửa thông báo lỗi',
    status: 'in_progress',
    assignee: 'agent',
  })
  await send('PATCH', '/api/tasks/BACK-1', { status: 'review', result: 'Đã sửa', comment: 'Xem giúp nội dung mới.' })
  const page = await browser.newPage({ viewport: { width: 320, height: 640 } })
  t.after(() => page.close())
  await page.goto(origin + '/#BACK')
  await page.locator('[data-task="BACK-1"] .task-title').click()
  const drawer = page.getByRole('dialog', { name: 'Sửa thông báo lỗi' })
  const history = drawer.getByRole('list')
  await history.getByText('Xem giúp nội dung mới.').waitFor()
  assert.match(await history.locator('li').nth(1).innerText(), /codex[\s\S]*chuyển từ Đang làm sang Chờ duyệt/)

  await drawer.getByRole('button', { name: 'Trả lại', exact: true }).click()
  const sendBack = drawer.getByRole('button', { name: 'Gửi và trả lại' })
  await sendBack.click()
  await drawer.getByText('Nhập lý do trả lại.').waitFor()
  await drawer.getByRole('textbox', { name: 'Lý do trả lại' }).fill('Thiếu dấu chấm cuối câu.')
  await sendBack.click()
  await page.getByText('Đã trả BACK-1 về Đang làm kèm góp ý.').waitFor()
  const events = (await app.inject('/api/tasks/BACK-1/events')).json()
  assert.deepEqual(events.at(-1), {
    ...events.at(-1),
    actor: 'me',
    kind: 'updated',
    body: 'Thiếu dấu chấm cuối câu.',
    changes: [{ field: 'status', from: 'review', to: 'in_progress' }],
  })
})

test('the header shows which Agent is connected and what it works on, and opens its tasks', async (t) => {
  const agent = { 'x-actor': 'claude' }
  await app.inject({ method: 'POST', url: '/api/projects', payload: { id: 'LIVE', name: 'Trực tiếp' } })
  t.after(() => app.inject({ method: 'DELETE', url: '/api/projects/LIVE' }))
  await app.inject({ method: 'POST', url: '/api/projects/LIVE/tasks', payload: { title: 'Viết trang giới thiệu' } })
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } })
  t.after(() => page.close())
  await page.goto(origin + '/#LIVE')
  const status = page.getByRole('button', { name: /^Trạng thái Agent/ })
  await page.getByRole('button', { name: 'Đã đồng bộ. Bấm để làm mới.' }).waitFor()
  const idleWidth = (await status.boundingBox())!.width
  assert.equal(await status.locator('[data-agent-count]').textContent(), '0')

  const sessionId = '5d3f7a2c-1b4e-4c8a-9f60-2a7e1c9b0d44'
  await app.inject({
    method: 'POST',
    url: '/api/agents/heartbeat',
    payload: { sessionId, client: 'claude-code', cwd: '/work/site' },
    headers: agent,
  })
  t.after(() => app.inject({ method: 'DELETE', url: '/api/agents/' + sessionId }))
  await app.inject({
    method: 'PATCH',
    url: '/api/tasks/LIVE-1',
    payload: { status: 'in_progress', assignee: 'agent' },
    headers: agent,
  })
  await page.evaluate(() => window.dispatchEvent(new Event('focus')))
  await page.getByRole('button', { name: 'Trạng thái Agent: claude đang làm LIVE-1' }).waitFor()
  // A single fixed-width icon counts active Agents; their identities remain in the panel and cards.
  await status.locator('[data-motion-icon="aiSquareSpark"] svg').waitFor()
  assert.equal(await status.locator('[data-agent-count]').textContent(), '1')
  assert.equal((await status.boundingBox())!.width, idleWidth)
  assert.equal(await status.locator('[data-agent-avatar]').count(), 0)
  const mascot = await page.locator('[data-task="LIVE-1"] [data-agent-avatar] img').elementHandle()
  await page.waitForFunction(
    (img) => img instanceof HTMLImageElement && img.currentSrc.includes('clawd-working'),
    mascot,
  )
  assert.equal(await page.locator('[data-task="LIVE-1"]').getByText('claude đang làm').count(), 1)
  // The card it works on stands out with a light running round its edge; no other card does.
  await page.locator('[data-task="LIVE-1"][data-working]').waitFor()
  assert.equal(await page.locator('[data-task][data-working]').count(), 1)
  const stroke = page.locator('[data-task="LIVE-1"] .working-edge rect[pathLength]')
  const geometry = await stroke.evaluate((rect) => {
    const box = rect.getBoundingClientRect()
    const card = rect.closest('[data-task]')!.getBoundingClientRect()
    const halfStroke = Number.parseFloat(getComputedStyle(rect).strokeWidth) / 2
    return [box.left - card.left, card.right - box.right, box.top - card.top, card.bottom - box.bottom].map((gap) =>
      Math.abs(gap - halfStroke),
    )
  })
  assert(
    geometry.every((difference) => difference < 0.1),
    'stroke follows all four outer edges',
  )
  assert.equal(await stroke.evaluate((el) => getComputedStyle(el).animationName), 'working-edge-lap')
  const startOffset = await stroke.evaluate((el) => getComputedStyle(el).strokeDashoffset)
  await page.waitForFunction((start) => {
    const path = document.querySelector('[data-task="LIVE-1"] .working-edge rect[pathLength]')
    return path && getComputedStyle(path).strokeDashoffset !== start
  }, startOffset)
  await page.emulateMedia({ reducedMotion: 'reduce' })
  assert.equal(await stroke.evaluate((el) => getComputedStyle(el).animationName), 'none')
  await page.waitForFunction((img) => img instanceof HTMLImageElement && img.currentSrc.endsWith('.svg'), mascot)
  await page.emulateMedia({ reducedMotion: 'no-preference' })

  await status.click()
  const panel = page.getByRole('dialog', { name: 'Agent' })
  const sessions = panel.getByRole('button', { name: '1 phiên của claude' })
  assert.equal(await sessions.getAttribute('aria-expanded'), 'false')
  await sessions.focus()
  await page.keyboard.press('Enter')
  await panel.getByText(/claude-code/).waitFor()
  await panel.getByText('/work/site').waitFor()
  await panel.getByRole('tab', { name: 'Hoạt động' }).click()
  await panel.getByRole('button', { name: /chuyển từ Cần làm sang Đang làm/ }).click()
  await page.getByRole('dialog', { name: 'Viết trang giới thiệu' }).waitFor()
  await page.keyboard.press('Escape')
  await page.getByRole('dialog', { name: 'Viết trang giới thiệu' }).waitFor({ state: 'hidden' })

  await app.inject({ method: 'DELETE', url: '/api/agents/' + sessionId })
  await page.evaluate(() => window.dispatchEvent(new Event('focus')))
  await page.getByRole('button', { name: /^Trạng thái Agent: claude hoạt động/ }).waitFor()
  assert.equal(await status.locator('[data-agent-count]').textContent(), '0')
  assert.equal((await status.boundingBox())!.width, idleWidth)
  // Once the Agent has gone, its card is an ordinary card again.
  await page.locator('[data-task="LIVE-1"][data-working]').waitFor({ state: 'detached' })
})

test('the review inbox shows each hand-off and approves or returns it in place at 320px', async (t) => {
  const agent = { 'x-actor': 'codex' }
  const send = (method: 'POST' | 'PATCH', url: string, payload: object) =>
    app.inject({ method, url, payload, headers: agent })
  await app.inject({ method: 'POST', url: '/api/projects', payload: { id: 'INBOX', name: 'Hộp duyệt' } })
  t.after(() => app.inject({ method: 'DELETE', url: '/api/projects/INBOX' }))
  for (const title of ['Sửa lỗi đăng nhập', 'Viết tài liệu', 'Thêm trang giá']) {
    await send('POST', '/api/projects/INBOX/tasks', { title, status: 'in_progress', assignee: 'agent' })
  }
  await send('PATCH', '/api/tasks/INBOX-1', {
    status: 'review',
    result: 'Đã sửa trường email.',
    verify: 'Đăng nhập › bỏ trống email › thấy thông báo.',
    comment: 'Xem kỹ thông báo lỗi.',
  })
  await send('PATCH', '/api/tasks/INBOX-2', { status: 'review', result: 'Đã viết README.' })
  await send('PATCH', '/api/tasks/INBOX-3', { status: 'review', result: 'Đã thêm trang.', priority: 'high' })
  // Other projects' review tasks would share the inbox, so narrow it to this one.
  const page = await browser.newPage({ viewport: { width: 320, height: 800 }, reducedMotion: 'reduce' })
  t.after(() => page.close())
  await page.goto(origin + '/#review')
  const inbox = page.getByRole('list', { name: 'Công việc chờ duyệt' })
  const items = inbox.getByRole('article')
  await items.first().waitFor()
  await page.getByRole('searchbox', { name: 'Tìm công việc' }).fill('INBOX')
  await page.getByText('Hiển thị 3/').waitFor()
  // Tasks filtered out fade away before they leave the list.
  await page.waitForFunction(() => document.querySelectorAll('[aria-label="Công việc chờ duyệt"] article').length === 3)
  // High priority first, then the longest waiting.
  assert.deepEqual(await items.getByRole('heading').allTextContents(), [
    'Thêm trang giá',
    'Sửa lỗi đăng nhập',
    'Viết tài liệu',
  ])
  const login = items.filter({ hasText: 'Sửa lỗi đăng nhập' })
  await login.getByText('Xem kỹ thông báo lỗi.').waitFor()
  await login.getByText('codex').waitFor()
  await login.getByText('Đã sửa trường email.').waitFor()
  const verify = login.getByRole('button', { name: 'Cách kiểm tra', exact: true })
  assert.equal(await verify.getAttribute('aria-expanded'), 'false')
  const steps = login.getByText('Đăng nhập › bỏ trống email › thấy thông báo.')
  await verify.focus()
  await page.keyboard.press('Enter')
  await steps.waitFor()
  await page.keyboard.press('Space')
  await steps.waitFor({ state: 'hidden' })
  assert.equal(await verify.evaluate((button) => document.activeElement === button), true)
  await page.keyboard.press('Enter')
  await steps.waitFor()

  await login.getByRole('button', { name: 'Trả lại' }).click()
  const send_back = login.getByRole('button', { name: 'Gửi và trả lại' })
  await send_back.click()
  await login.getByText('Nhập nội dung bình luận.').waitFor()
  await login.getByRole('textbox', { name: 'Lý do trả lại' }).fill('Thiếu thông báo khi mật khẩu sai.')
  await send_back.click()
  await page.getByText('Đã trả INBOX-1 về Đang làm kèm góp ý.').waitFor()
  await login.waitFor({ state: 'detached' })
  const events = (await app.inject('/api/tasks/INBOX-1/events')).json()
  assert.equal(events.at(-1).body, 'Thiếu thông báo khi mật khẩu sai.')

  const approve = items.filter({ hasText: 'Thêm trang giá' }).getByRole('button', { name: 'Duyệt' })
  await approve.focus()
  await page.keyboard.press('Enter')
  await page.getByText('Đã duyệt INBOX-3.').waitFor()
  assert.equal((await app.inject('/api/tasks/INBOX-3')).json().status, 'done')
  await items.filter({ hasText: 'Thêm trang giá' }).waitFor({ state: 'detached' })
  // Focus moved on to the next task instead of falling back to the page.
  assert.equal(
    await page.evaluate(() => document.activeElement?.closest('article')?.textContent?.includes('Viết tài liệu')),
    true,
  )
})

test('a card an Agent changes moves lane, names the Agent, lights up briefly and shows a return', async (t) => {
  const agent = { 'x-actor': 'claude' }
  await app.inject({ method: 'POST', url: '/api/projects', payload: { id: 'CARD', name: 'Thẻ' } })
  t.after(() => app.inject({ method: 'DELETE', url: '/api/projects/CARD' }))
  await app.inject({ method: 'POST', url: '/api/projects/CARD/tasks', payload: { title: 'Làm trang liên hệ' } })
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } })
  t.after(() => page.close())
  await page.goto(origin + '/#CARD')
  const card = page.locator('[data-task="CARD-1"]')
  await page.locator('[data-lane="todo"] [data-task="CARD-1"]').waitFor()
  // Nothing an Agent did before the page opened lights up.
  assert.equal(await card.getAttribute('data-flash'), null)

  await app.inject({
    method: 'PATCH',
    url: '/api/tasks/CARD-1',
    payload: { status: 'in_progress', assignee: 'agent' },
    headers: agent,
  })
  await page.evaluate(() => window.dispatchEvent(new Event('focus')))
  await page.locator('[data-lane="in_progress"] [data-task="CARD-1"][data-flash]').waitFor()
  await card.getByText('claude', { exact: true }).waitFor()
  await card.getByText('vừa xong').waitFor()
  await page.locator('[data-lane="in_progress"]').getByText('1', { exact: true }).first().waitFor()
  await page.locator('[data-task="CARD-1"]:not([data-flash])').waitFor({ timeout: 5000 })

  await app.inject({ method: 'PATCH', url: '/api/tasks/CARD-1', payload: { status: 'review' }, headers: agent })
  await app.inject({
    method: 'PATCH',
    url: '/api/tasks/CARD-1',
    payload: { status: 'in_progress', comment: 'Thiếu bản đồ.' },
    headers: { 'x-actor': 'me' },
  })
  await page.evaluate(() => window.dispatchEvent(new Event('focus')))
  const returned = page.locator('[data-lane="in_progress"] [data-task="CARD-1"]').getByText('Bị trả lại')
  await returned.waitFor()
  assert.equal(await returned.getAttribute('title'), 'Lý do: Thiếu bản đồ.')
})

test('the four lanes stay in one row and scroll sideways when the board is narrow', async (t) => {
  for (const [width, scrolls] of [
    [1024, true],
    [1440, false],
  ] as const) {
    const page = await browser.newPage({ viewport: { width, height: 800 } })
    t.after(() => page.close())
    await page.goto(origin + '/#VB')
    await page.locator('[data-lane="done"]').waitFor()
    const tops = await page
      .locator('[data-lane]')
      .evaluateAll((lanes) => lanes.map((lane) => (lane as HTMLElement).offsetTop))
    assert.equal(new Set(tops).size, 1, width + 'px: lanes share a row')
    const overflow = await page.locator('.board-grid').evaluate((board) => board.scrollWidth > board.clientWidth + 1)
    assert.equal(overflow, scrolls, width + 'px: board scrolls sideways = ' + scrolls)
  }
})

test('a dropped card settles from where it was let go and never flashes back to its old lane', async (t) => {
  await app.inject({ method: 'POST', url: '/api/projects', payload: { id: 'LAND', name: 'Hạ cánh' } })
  t.after(() => app.inject({ method: 'DELETE', url: '/api/projects/LAND' }))
  const task = (
    await app.inject({ method: 'POST', url: '/api/projects/LAND/tasks', payload: { title: 'Thả tôi' } })
  ).json()
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } })
  t.after(() => page.close())
  await page.goto(origin + '/#LAND')
  const card = page.locator('[data-task="' + task.id + '"]')
  await card.waitFor()
  const start = (await card.boundingBox())!
  // Record the card's left edge on every frame from just before the drop.
  const record = () =>
    page.evaluate((id) => {
      const frames: number[] = []
      const projected: string[] = []
      Object.assign(window, { frames_: frames, projected_: projected })
      // A layout projection writes a transform on the card's wrapper even if it lasts less than a painted frame.
      new MutationObserver((records) => {
        for (const record of records) {
          const wrapper = record.target as HTMLElement
          if (wrapper.querySelector('[data-task="' + id + '"]') && /translate/.test(wrapper.style.transform))
            projected.push(wrapper.style.transform)
        }
      }).observe(document.querySelector('.board-grid')!, {
        attributes: true,
        attributeFilter: ['style'],
        subtree: true,
      })
      const t0 = performance.now()
      const tick = () => {
        const el = document.querySelector('[data-task="' + id + '"]')
        if (el) frames.push(Math.round(el.getBoundingClientRect().left))
        if (performance.now() - t0 < 900) requestAnimationFrame(tick)
      }
      requestAnimationFrame(tick)
    }, task.id)
  const handle = await grip(card)
  const lane = await page.locator('[data-lane="in_progress"]').boundingBox()
  assert(handle && lane)
  const x = handle.x + handle.width / 2,
    y = handle.y + handle.height / 2
  await card.hover()
  await page.mouse.move(x, y)
  await page.mouse.down()
  await page.mouse.move(x + 18, y, { steps: 4 })
  await page.locator('[data-dnd-dragging]').waitFor()
  await page.mouse.move(lane.x + lane.width / 2, lane.y + 80, { steps: 16 })
  await page.locator('[data-lane="in_progress"][data-over="true"]').waitFor()
  // dnd-kit keeps a placeholder with the same id while dragging; the first match is the card being dragged.
  const dropX = await page.evaluate(
    (id) => Math.round(document.querySelector('[data-task="' + id + '"]')!.getBoundingClientRect().left),
    task.id,
  )
  await record()
  await page.mouse.up()
  await page.locator('[data-lane="in_progress"] [data-task="' + task.id + '"]').waitFor()
  await page.waitForTimeout(1000)
  const { frames, projected } = await page.evaluate(() => {
    const recorded = window as unknown as { frames_: number[]; projected_: string[] }
    return { frames: recorded.frames_, projected: recorded.projected_ }
  })
  assert.deepEqual(projected, [], 'no layout projection pulls the dropped card back')
  const slot = Math.round((await card.boundingBox())!.x)
  assert(slot > start.x + 100, 'the card ends in the next lane')
  // From the drop point it only moves toward its slot: no frame back at (or behind) the lane it left.
  assert(Math.min(...frames) >= Math.min(dropX, slot) - 2, 'frames: ' + frames.join(' '))
  for (let i = 1; i < frames.length; i++) {
    assert(Math.abs(frames[i]! - slot) <= Math.abs(frames[i - 1]! - slot) + 2, 'frames: ' + frames.join(' '))
  }
})

test('a card can be dragged by its title, and a plain click on the title still opens it', async (t) => {
  await app.inject({ method: 'POST', url: '/api/projects', payload: { id: 'GRAB', name: 'Nắm tiêu đề' } })
  t.after(() => app.inject({ method: 'DELETE', url: '/api/projects/GRAB' }))
  const task = (
    await app.inject({ method: 'POST', url: '/api/projects/GRAB/tasks', payload: { title: 'Kéo từ tiêu đề' } })
  ).json()
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } })
  t.after(() => page.close())
  await page.goto(origin + '/#GRAB')
  const title = page.locator('[data-task="' + task.id + '"] .task-title')
  await title.waitFor()

  const from = (await title.boundingBox())!
  const lane = (await page.locator('[data-lane="review"]').boundingBox())!
  const x = from.x + from.width / 2,
    y = from.y + from.height / 2
  await page.mouse.move(x, y)
  await page.mouse.down()
  await page.mouse.move(x + 18, y, { steps: 4 })
  await page.locator('[data-dnd-dragging]').waitFor()
  await page.mouse.move(lane.x + lane.width / 2, lane.y + 80, { steps: 16 })
  await page.locator('[data-lane="review"][data-over="true"]').waitFor()
  await page.mouse.up()
  await page.locator('[data-lane="review"] [data-task="' + task.id + '"]').waitFor()
  await page.locator('[data-slot="toast"][data-type="success"]').waitFor()
  assert.equal((await app.inject('/api/tasks/' + task.id)).json().status, 'review')
  // Letting go after a drag does not count as a click on the title.
  await page.waitForTimeout(300)
  assert.equal(await page.getByRole('dialog', { name: 'Kéo từ tiêu đề' }).count(), 0)

  await page.locator('[data-lane="review"] [data-task="' + task.id + '"] .task-title').click()
  await page.getByRole('dialog', { name: 'Kéo từ tiêu đề' }).waitFor()
})

test('borders and focus rings are never cut off and the page never scrolls sideways', async (t) => {
  await app.inject({
    method: 'PATCH',
    url: '/api/tasks/VB-5',
    payload: { result: 'Đã kiểm tra.' },
    headers: { 'x-actor': 'claude' },
  })
  const screens: [string, string, (page: Page) => Promise<void>][] = [
    ['board', '/#VB', async () => {}],
    [
      'docs',
      '/#docs',
      async (page) => {
        await page.getByRole('heading', { name: 'Dùng qua MCP' }).waitFor()
      },
    ],
    [
      'review return form',
      '/#review',
      async (page) => {
        await page.getByRole('article').first().getByRole('button', { name: 'Trả lại' }).click()
        await page.getByRole('textbox', { name: 'Lý do trả lại' }).waitFor()
      },
    ],
    [
      'task edit',
      '/#VB',
      async (page) => {
        await page.locator('[data-task="VB-5"] .task-title').click()
        await page.getByRole('button', { name: 'Chỉnh sửa' }).click()
        await page.getByRole('textbox', { name: 'Tiêu đề' }).waitFor()
      },
    ],
  ]
  for (const width of [1280, 320]) {
    for (const [name, path, open] of screens) {
      const page = await browser.newPage({ viewport: { width, height: 800 }, reducedMotion: 'reduce' })
      t.after(() => page.close())
      await page.goto(origin + path)
      if (path !== '/#docs') await page.locator('[data-task], article').first().waitFor()
      await open(page)
      await page.waitForTimeout(400)
      assert.deepEqual(await findClippedControls(page), [], `${width}px ${name}: nothing clipped`)
      const spill = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
      assert.equal(spill, 0, `${width}px ${name}: the page does not scroll sideways`)
    }
  }
})

test('on a busy machine a dropped card still goes straight to its new lane, and an Agent move still glides', async (t) => {
  await app.inject({ method: 'POST', url: '/api/projects', payload: { id: 'BUSY', name: 'Máy bận' } })
  t.after(() => app.inject({ method: 'DELETE', url: '/api/projects/BUSY' }))
  const task = (
    await app.inject({ method: 'POST', url: '/api/projects/BUSY/tasks', payload: { title: 'Kéo khi máy bận' } })
  ).json()
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } })
  t.after(() => page.close())
  // Slow the CPU down so that dnd-kit, React and the browser's paint can interleave as they do on a loaded laptop.
  const cdp = await page.context().newCDPSession(page)
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 6 })
  await page.goto(origin + '/#BUSY')
  await page.locator('[data-task="' + task.id + '"]').waitFor()
  const record = () =>
    page.evaluate((id) => {
      const xs: number[] = []
      Object.assign(window, { xs_: xs })
      const t0 = performance.now()
      const tick = () => {
        const el = document.querySelector('[data-task="' + id + '"]')
        if (el) xs.push(Math.round(el.getBoundingClientRect().left))
        if (performance.now() - t0 < 2500) requestAnimationFrame(tick)
      }
      requestAnimationFrame(tick)
    }, task.id)
  const recorded = () => page.evaluate(() => (window as unknown as { xs_: number[] }).xs_)
  const lanes = ['todo', 'in_progress', 'review', 'done', 'todo']
  for (let i = 0; i < 4; i++) {
    const from = lanes[i]!,
      to = lanes[i + 1]!
    const card = page.locator(`[data-lane="${from}"] [data-task="${task.id}"]`)
    await card.hover()
    const box = (await card.boundingBox())!
    const lane = (await page.locator(`[data-lane="${to}"]`).boundingBox())!
    const x = box.x + box.width / 2,
      y = box.y + 20
    await page.mouse.move(x, y)
    await page.mouse.down()
    await page.mouse.move(x + 18, y, { steps: 4 })
    await page.locator('[data-dnd-dragging]').waitFor()
    await page.mouse.move(lane.x + lane.width / 2, lane.y + 80, { steps: 10 })
    await page.locator(`[data-lane="${to}"][data-over="true"]`).waitFor()
    await record()
    await page.mouse.up()
    await page.locator(`[data-lane="${to}"] [data-task="${task.id}"]`).waitFor()
    await page.waitForTimeout(2600)
    const xs = await recorded()
    const slot = xs.at(-1)!
    // Every frame after the drop is at least as close to the new slot as the drop point was: never back to the old lane.
    const limit = Math.abs(xs[0]! - slot) + 6
    assert(
      xs.every((left) => Math.abs(left - slot) <= limit),
      `${from} → ${to}: old lane at ${Math.round(box.x)}, frames ${xs.join(' ')}`,
    )
  }

  await record()
  await app.inject({
    method: 'PATCH',
    url: '/api/tasks/' + task.id,
    payload: { status: 'review' },
    headers: { 'x-actor': 'claude' },
  })
  await page.evaluate(() => window.dispatchEvent(new Event('focus')))
  await page.locator('[data-lane="review"] [data-task="' + task.id + '"]').waitFor()
  await page.waitForTimeout(2600)
  const glide = new Set(await recorded())
  assert(glide.size > 4, 'an Agent move passes through positions between the lanes: ' + [...glide].join(' '))
})

test('the API docs read as a page: an outline that follows the reading, and code that copies', async (t) => {
  const context = await browser.newContext({
    viewport: { width: 1440, height: 900 },
    permissions: ['clipboard-read', 'clipboard-write'],
  })
  t.after(() => context.close())
  const page = await context.newPage()
  await page.goto(origin + '/#VB')
  await page.getByRole('link', { name: 'Tài liệu API' }).click()
  await page.getByRole('heading', { name: 'Tài liệu API', level: 1 }).waitFor()
  assert.equal(await page.getByRole('link', { name: 'Bản văn bản cho Agent' }).getAttribute('href'), '/api/guide')

  const outline = page.getByRole('navigation', { name: 'Mục lục' })
  await outline.getByRole('button', { name: 'Dùng qua MCP' }).and(page.locator('[aria-current="location"]')).waitFor()
  await page.evaluate(() => document.getElementById('ban-giao')!.scrollIntoView({ block: 'start' }))
  await outline.getByRole('button', { name: 'Bàn giao' }).and(page.locator('[aria-current="location"]')).waitFor()
  await outline.getByRole('button', { name: 'Tham chiếu' }).click()
  await outline.getByRole('button', { name: 'Tham chiếu' }).and(page.locator('[aria-current="location"]')).waitFor()

  await page.locator('.docs-code').first().getByRole('button', { name: 'Sao chép' }).click()
  assert.match(await page.evaluate(() => navigator.clipboard.readText()), /^claude mcp add --scope user vibeboard/)
  // The guide's placeholder path is replaced by this checkout's.
  assert.equal(await page.getByText('/đường/dẫn/VibeBoard').count(), 0)
})

test('a form says nothing while it is filled in, shows errors on save, and clears each one as it is fixed', async (t) => {
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } })
  t.after(() => page.close())
  await page.goto(origin + '/#VB')
  await page.getByRole('button', { name: 'Thêm dự án', exact: true }).click()
  const dialog = page.getByRole('dialog', { name: 'Tạo dự án' })
  const name = dialog.getByRole('textbox', { name: 'Tên dự án' })
  const code = dialog.getByRole('textbox', { name: 'Mã dự án' })
  await name.waitFor()
  // Leaving fields, empty or with a value that is not valid yet, is not a reason to complain.
  await dialog.getByRole('textbox', { name: 'Mô tả' }).click()
  await code.fill('1')
  await dialog.getByRole('textbox', { name: 'Thư mục repo' }).click()
  await name.click()
  await page.waitForTimeout(200)
  assert.equal(await dialog.getByRole('alert').count(), 0)
  assert.equal(await dialog.locator('[aria-invalid="true"]').count(), 0)

  await dialog.getByRole('button', { name: 'Tạo dự án' }).click()
  await dialog.getByText('Nhập tên dự án.').waitFor()
  await dialog.getByText('Bắt đầu mã bằng chữ cái A–Z và chỉ dùng chữ cái hoặc chữ số.').waitFor()
  assert.equal(await name.evaluate((el) => el === document.activeElement), true)
  // Fixing a field clears its error at once, without saving again.
  await name.fill('Mới')
  await dialog.getByText('Nhập tên dự án.').waitFor({ state: 'detached' })
  assert.equal(await dialog.getByRole('alert').count(), 1)
  // The form holds unsaved input, so closing asks first.
  await page.keyboard.press('Escape')
  await page.getByRole('dialog', { name: 'Bỏ thay đổi chưa lưu?' }).getByRole('button', { name: 'Bỏ thay đổi' }).click()
  await dialog.waitFor({ state: 'hidden' })

  await page.getByRole('button', { name: 'Thêm công việc' }).first().click()
  const task = page.getByRole('dialog', { name: 'Thêm công việc' })
  await task.getByRole('textbox', { name: 'Mô tả' }).click()
  await task.getByRole('button', { name: /^Kết quả và cách kiểm tra/ }).click()
  await task.getByRole('textbox', { name: 'Kết quả thực hiện' }).click()
  await page.waitForTimeout(200)
  assert.equal(await task.getByRole('alert').count(), 0)
  await task.getByRole('button', { name: 'Tạo công việc' }).click()
  await task.getByText('Nhập tiêu đề công việc.').waitFor()
})

test('names in the task history sit on the same baseline as the words next to them', async (t) => {
  await app.inject({ method: 'POST', url: '/api/projects', payload: { id: 'LINE', name: 'Thẳng hàng' } })
  t.after(() => app.inject({ method: 'DELETE', url: '/api/projects/LINE' }))
  await app.inject({ method: 'POST', url: '/api/projects/LINE/tasks', payload: { title: 'Kiểm tra dòng' } })
  await app.inject({
    method: 'PATCH',
    url: '/api/tasks/LINE-1',
    payload: { status: 'in_progress' },
    headers: { 'x-actor': 'codex' },
  })
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 } })
  t.after(() => page.close())
  await page.goto(origin + '/#LINE')
  await page.locator('[data-task="LINE-1"] .task-title').click()
  await page.locator('.activity-list li').nth(1).waitFor()
  const gaps = await page.evaluate(() =>
    [...document.querySelectorAll('.activity-list .activity-meta')].map((row) => {
      const name = row.querySelector('span > span.truncate')!.getBoundingClientRect()
      const summary = row.children[1]!.getBoundingClientRect()
      return Math.abs(summary.bottom - name.bottom)
    }),
  )
  assert(gaps.length >= 2 && gaps.every((gap) => gap < 0.5), 'baseline gaps: ' + gaps.join(' '))
})

test('copying from the Agent guide keeps the dialog still, and only a refused copy explains itself', async (t) => {
  for (const allowed of [true, false]) {
    const context = await browser.newContext({
      viewport: { width: 1280, height: 900 },
      permissions: allowed ? ['clipboard-read', 'clipboard-write'] : [],
    })
    t.after(() => context.close())
    const page = await context.newPage()
    await page.goto(origin + '/#VB')
    await page.getByRole('button', { name: 'Hướng dẫn Agent' }).click()
    const dialog = page.getByRole('dialog', { name: 'Hướng dẫn Agent' })
    await dialog.getByText('Cài MCP cho Claude Code').waitFor()
    // Let the opening animation settle before measuring.
    await dialog.evaluate((el) => Promise.all(el.getAnimations({ subtree: true }).map((a) => a.finished)))
    await page.waitForTimeout(800)
    if (!allowed)
      await page.evaluate(() => {
        navigator.clipboard.writeText = () => Promise.reject(new DOMException('denied', 'NotAllowedError'))
      })
    await page.evaluate(() => {
      const box = document.querySelector('[role="dialog"]')!
      const heights = new Set([Math.round(box.getBoundingClientRect().height)])
      Object.assign(window, { dialogHeights: heights })
      const t0 = performance.now()
      const tick = () => {
        heights.add(Math.round(box.getBoundingClientRect().height))
        if (performance.now() - t0 < 1200) requestAnimationFrame(tick)
      }
      requestAnimationFrame(tick)
    })
    await dialog.getByRole('button', { name: 'Sao chép lệnh' }).click()
    await page.waitForTimeout(1300)
    const heights = await page.evaluate(() => [...(window as unknown as { dialogHeights: Set<number> }).dialogHeights])
    const hint = dialog.getByText('Trình duyệt chặn sao chép. Hãy chọn đoạn văn bản để sao chép thủ công.')
    if (allowed) {
      assert.deepEqual(heights.length, 1, 'dialog heights: ' + heights.join(', '))
      await dialog.getByRole('button', { name: 'Đã sao chép' }).waitFor()
      assert.equal(await hint.count(), 0)
      assert.match(await page.evaluate(() => navigator.clipboard.readText()), /^claude mcp add /)
    } else {
      await hint.waitFor()
      assert.equal(await dialog.getByRole('button', { name: 'Đã sao chép' }).count(), 0)
    }
  }
})

test('milestones are managed in project settings and picked in the task form', async (t) => {
  await app.inject({ method: 'POST', url: '/api/projects', payload: { id: 'MILE', name: 'Mốc thử' } })
  t.after(() => app.inject({ method: 'DELETE', url: '/api/projects/MILE' }))
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 } })
  t.after(() => page.close())
  await page.goto(origin + '/#MILE')
  await page.getByRole('button', { name: 'Cài đặt dự án' }).click()
  const settings = page.getByRole('dialog', { name: 'Cài đặt dự án' })
  await settings.getByRole('button', { name: /^Mốc và nhãn/ }).click()
  const section = settings.getByRole('region', { name: 'Mốc', exact: true })
  assert.equal(await section.getByRole('textbox').count(), 0)
  for (const name of ['1.0', '1.1']) {
    await section.getByRole('button', { name: 'Thêm mốc' }).click()
    await settings.getByRole('textbox', { name: 'Tên mốc mới' }).fill(name)
    await section.getByRole('button', { name: 'Lưu mốc' }).click()
    await settings.locator(`[data-milestone="${name}"]`).waitFor()
  }
  await section.getByRole('button', { name: 'Sửa mốc 1.1' }).click()
  await section.getByRole('button', { name: 'Chuyển mốc 1.1 lên' }).click()
  await page.waitForFunction(
    () =>
      [...document.querySelectorAll('[data-milestone]')].map((el) => el.getAttribute('data-milestone')).join() ===
      '1.1,1.0',
  )
  const saved = await app.inject('/api/projects/MILE/milestones')
  assert.deepEqual(
    saved.json().map((m: { name: string }) => m.name),
    ['1.1', '1.0'],
  )

  await section.getByRole('checkbox', { name: 'Đã đóng' }).check()
  await section.getByRole('button', { name: 'Lưu mốc' }).click()
  await section.getByRole('form', { name: 'Sửa mốc 1.1', exact: true }).waitFor({ state: 'detached' })
  await section.getByRole('button', { name: 'Sửa mốc 1.0' }).click()
  await section.getByRole('textbox', { name: 'Tên mốc 1.0', exact: true }).waitFor()
  await section.getByRole('button', { name: 'Đặt làm mốc đang làm' }).click()
  await section.locator('[data-milestone="1.0"]').getByText('Đang làm', { exact: true }).waitFor()
  await section.getByRole('button', { name: 'Hủy', exact: true }).click()
  await page.waitForFunction(async () => {
    const res = await fetch('/api/projects/MILE/milestones')
    return (await res.json()).some((m: { name: string; closed: boolean }) => m.name === '1.1' && m.closed)
  })
  await page.keyboard.press('Escape')

  await page.getByRole('button', { name: 'Thêm công việc' }).first().click()
  const form = page.getByRole('dialog', { name: 'Thêm công việc' })
  await form.getByRole('button', { name: /^Thông tin bổ sung/ }).click()
  const milestone = form.getByRole('combobox', { name: 'Mốc' })
  assert.match(await milestone.innerText(), /1\.0/)
  await milestone.click()
  // Wait for the list to be open before checking what it leaves out, and for it to close again after.
  await page.getByRole('option', { name: 'Không có mốc' }).waitFor()
  assert.equal(await page.getByRole('option', { name: /1\.1/ }).count(), 0)
  await page.keyboard.press('Escape')
  await page.getByRole('listbox').waitFor({ state: 'hidden' })
  await form.getByRole('textbox', { name: 'Tiêu đề' }).fill('Việc của mốc 1.0')
  await form.getByRole('button', { name: 'Tạo công việc' }).click()
  await page.locator('[data-task="MILE-1"]').getByText('· 1.0').waitFor()
  assert.equal((await app.inject('/api/tasks/MILE-1')).json().milestone, '1.0')

  await page.setViewportSize({ width: 320, height: 640 })
  await page.getByRole('button', { name: 'Cài đặt dự án' }).click()
  await settings.getByRole('button', { name: /^Mốc và nhãn/ }).click()
  await section.getByRole('button', { name: 'Sửa mốc 1.0' }).click()
  const name = section.getByRole('textbox', { name: 'Tên mốc 1.0' })
  await name.fill('1.1')
  await page.keyboard.press('Escape')
  const guard = page.getByRole('dialog', { name: 'Bỏ thay đổi chưa lưu?' })
  await guard.getByRole('button', { name: 'Tiếp tục sửa' }).click()
  await page.waitForFunction((el) => document.activeElement === el, await name.elementHandle())
  assert.equal(await name.inputValue(), '1.1')
  await section.getByRole('button', { name: 'Lưu mốc' }).click()
  await section.getByRole('alert').waitFor()
  assert.equal(await section.getByRole('button', { name: 'Bỏ chọn mốc đang làm' }).isDisabled(), true)
  await name.fill('Bản chính thức')
  await section.getByLabel('Ngày của mốc 1.0').fill('2099-12-15')
  await section.getByRole('button', { name: 'Lưu mốc' }).click()
  const renamed = section.locator('[data-milestone="Bản chính thức"]')
  await renamed.getByText('Đang làm', { exact: true }).waitFor()
  assert.equal(await renamed.locator('time').getAttribute('datetime'), '2099-12-15')
  assert.equal((await app.inject('/api/tasks/MILE-1')).json().milestone, 'Bản chính thức')
  await renamed.getByRole('button', { name: 'Sửa mốc Bản chính thức' }).click()
  await section.getByRole('button', { name: 'Xóa mốc Bản chính thức' }).click()
  await page.getByRole('alertdialog').getByRole('button', { name: 'Xác nhận xóa' }).click()
  await renamed.waitFor({ state: 'detached' })
  assert.equal((await app.inject('/api/tasks/MILE-1')).json().milestone, null)
  const workspace = (await app.inject('/api/workspace')).json()
  assert.equal(workspace.projects.find((project: { id: string }) => project.id === 'MILE').activeMilestone, null)
  assert.equal(await section.evaluate((el) => el.scrollWidth <= el.clientWidth), true)
})

test('labels are managed in project settings, picked in the task form, and shown three at a time', async (t) => {
  await app.inject({ method: 'POST', url: '/api/projects', payload: { id: 'LAB', name: 'Nhãn thử' } })
  t.after(() => app.inject({ method: 'DELETE', url: '/api/projects/LAB' }))
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 } })
  t.after(() => page.close())
  await page.goto(origin + '/#LAB')
  await page.getByRole('button', { name: 'Cài đặt dự án' }).click()
  const settings = page.getByRole('dialog', { name: 'Cài đặt dự án' })
  await settings.getByRole('button', { name: /^Mốc và nhãn/ }).click()
  await settings.getByRole('button', { name: /^Nhập và xuất/ }).click()
  const add = settings.getByRole('button', { name: 'Thêm nhãn', exact: true })
  const save = settings.getByRole('button', { name: 'Lưu nhãn', exact: true })
  const saveProject = settings.getByRole('button', { name: 'Lưu thông tin', exact: true })
  assert.equal(await settings.getByRole('radiogroup').count(), 0)
  for (const name of ['ui', 'bug', 'docs', 'api']) {
    await add.click()
    const input = settings.getByRole('textbox', { name: 'Tên nhãn mới' })
    await input.fill(name)
    assert.equal(await saveProject.isDisabled(), true)
    if (name === 'ui') {
      assert.equal(await settings.getByRole('link', { name: 'Xuất JSON' }).isVisible(), true)
      assert.equal(await settings.getByRole('button', { name: 'Nhập JSON', exact: true }).isDisabled(), true)
      await page.keyboard.press('Escape')
      const discard = page.getByRole('dialog', { name: 'Bỏ thay đổi chưa lưu?' })
      await discard.getByRole('button', { name: 'Tiếp tục sửa' }).click()
      await page.waitForFunction(() => document.activeElement?.getAttribute('aria-label') === 'Tên nhãn mới')
      assert.equal(await input.inputValue(), name)
    }
    await save.click()
    await settings.locator(`[data-label="${name}"]`).waitFor()
  }
  assert.equal(await settings.getByRole('radiogroup').count(), 0)
  assert.equal(await settings.getByRole('button', { name: /^Xóa nhãn/ }).count(), 0)
  await page.setViewportSize({ width: 320, height: 640 })
  const editBug = settings.getByRole('button', { name: 'Sửa nhãn bug' })
  await editBug.focus()
  await editBug.press('Enter')
  const palette = settings.getByRole('radiogroup', { name: 'Màu nhãn bug' })
  const blue = palette.getByRole('radio', { name: 'Xanh dương' })
  await blue.focus()
  await page.keyboard.press('ArrowRight')
  assert.equal(await blue.isChecked(), false)
  await palette.getByRole('radio', { name: 'Hồng' }).click()
  assert.equal(await settings.evaluate((el) => el.scrollWidth <= el.clientWidth), true)
  await save.click()
  await editBug.waitFor()
  await settings.getByRole('button', { name: 'Sửa nhãn docs' }).click()
  const rename = settings.getByRole('textbox', { name: 'Tên nhãn docs' })
  await rename.fill('tài liệu')
  await rename.press('Enter')
  await settings.locator('[data-label="tài liệu"]').waitFor()
  const saved = (await app.inject('/api/projects/LAB/labels')).json()
  assert.deepEqual(
    saved.map((l: { name: string; color: string }) => `${l.name}:${l.color}`),
    ['api:blue', 'bug:rose', 'tài liệu:blue', 'ui:blue'],
  )
  // Another session removes an edited label: the editor releases the project guard and other edit buttons.
  await add.click()
  await settings.getByRole('textbox', { name: 'Tên nhãn mới' }).fill('Tạm')
  await save.click()
  const ephemeral = (await app.inject('/api/projects/LAB/labels'))
    .json()
    .find((item: { name: string }) => item.name === 'Tạm')
  await settings.getByRole('button', { name: 'Sửa nhãn Tạm' }).click()
  await settings.getByRole('textbox', { name: 'Tên nhãn Tạm' }).fill('Đang sửa')
  await app.inject({ method: 'DELETE', url: '/api/labels/' + ephemeral.id })
  await page.evaluate(() => window.dispatchEvent(new Event('focus')))
  await settings.locator('[data-label="Tạm"]').waitFor({ state: 'detached' })
  assert.equal(await saveProject.isEnabled(), true)
  await editBug.click()
  const edit = settings.getByRole('form', { name: 'Sửa nhãn bug' })
  await edit.getByRole('button', { name: 'Xóa nhãn bug' }).click()
  await page.getByRole('alertdialog', { name: 'Xóa nhãn bug' }).getByRole('button', { name: 'Giữ lại' }).click()
  await edit.getByRole('button', { name: 'Hủy', exact: true }).click()
  await page.setViewportSize({ width: 1280, height: 900 })
  await page.keyboard.press('Escape')

  await page.getByRole('button', { name: 'Thêm công việc' }).first().click()
  const form = page.getByRole('dialog', { name: 'Thêm công việc' })
  await form.getByRole('textbox', { name: 'Tiêu đề' }).fill('Nhiều nhãn')
  await form.getByRole('button', { name: /^Thông tin bổ sung/ }).click()
  for (const name of ['ui', 'bug', 'tài liệu', 'api']) await form.getByRole('button', { name, exact: true }).click()
  assert.equal(await form.getByRole('button', { name: 'ui', exact: true }).getAttribute('aria-pressed'), 'true')
  await form.getByRole('button', { name: 'Tạo công việc' }).click()
  const card = page.locator('[data-task="LAB-1"]')
  await card.getByText('+1').waitFor()
  assert.equal(await card.locator('[aria-label^="Nhãn:"] > span').count(), 4) // three chips and "+1"
  assert.deepEqual((await app.inject('/api/tasks/LAB-1')).json().labels, ['api', 'bug', 'tài liệu', 'ui'])
})

test('due dates show on cards, overdue only while the task is not done', async (t) => {
  await app.inject({ method: 'POST', url: '/api/projects', payload: { id: 'DUE', name: 'Hạn chót' } })
  t.after(() => app.inject({ method: 'DELETE', url: '/api/projects/DUE' }))
  const me = { 'x-actor': 'me' }
  await app.inject({ method: 'POST', url: '/api/projects/DUE/tasks', payload: { title: 'Trễ', dueDate: '2020-01-02' } })
  await app.inject({
    method: 'POST',
    url: '/api/projects/DUE/tasks',
    payload: { title: 'Xong rồi', dueDate: '2020-01-02', status: 'done' },
    headers: me,
  })
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 } })
  t.after(() => page.close())
  await page.goto(origin + '/#DUE')
  await page.locator('[data-task="DUE-1"]').getByText('Quá hạn · 2/1/2020').waitFor()
  const done = page.locator('[data-task="DUE-2"]')
  await done.getByText('Hạn 2/1/2020').waitFor()
  assert.equal(await done.locator('[data-overdue]').count(), 0)

  await page.getByRole('button', { name: 'Thêm công việc' }).first().click()
  const form = page.getByRole('dialog', { name: 'Thêm công việc' })
  await form.getByRole('textbox', { name: 'Tiêu đề' }).fill('Có hạn')
  await form.getByRole('button', { name: /^Thông tin bổ sung/ }).click()
  await form.getByLabel('Hạn chót').fill('2099-03-04')
  await form.getByRole('button', { name: 'Tạo công việc' }).click()
  await page.locator('[data-task="DUE-3"]').getByText('Hạn 4/3/2099').waitFor()
  assert.equal((await app.inject('/api/tasks/DUE-3')).json().dueDate, '2099-03-04')
})

test('the task history spells out milestone, label, due date and verify changes', async (t) => {
  const me = { 'x-actor': 'me' }
  const send = (method: 'POST' | 'PATCH', url: string, payload: object) =>
    app.inject({ method, url, payload, headers: me })
  await send('POST', '/api/projects', { id: 'HIST', name: 'Lịch sử' })
  t.after(() => app.inject({ method: 'DELETE', url: '/api/projects/HIST' }))
  for (const name of ['1.0', '1.1']) await send('POST', '/api/projects/HIST/milestones', { name })
  for (const name of ['ui', 'bug']) await send('POST', '/api/projects/HIST/labels', { name })
  await send('POST', '/api/projects/HIST/tasks', { title: 'Theo dõi' })
  await send('PATCH', '/api/tasks/HIST-1', { milestone: '1.0', labels: ['ui', 'bug'], dueDate: '2099-12-24' })
  await send('PATCH', '/api/tasks/HIST-1', { milestone: '1.1', dueDate: '2099-12-31', verify: 'Mở trang' })
  await send('PATCH', '/api/tasks/HIST-1', { milestone: null, labels: [], dueDate: null })
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 } })
  t.after(() => page.close())
  await page.goto(origin + '/#HIST')
  await page.locator('[data-task="HIST-1"] .task-title').click()
  const history = page.locator('.activity-list')
  await history.locator('li').nth(3).waitFor()
  const lines = (await history.locator('.activity-meta').allInnerTexts()).map((line) => line.replace(/\s+/g, ' '))
  assert.match(lines[1]!, /đưa vào mốc 1\.0, đổi nhãn thành bug, ui, đặt hạn chót 24\/12\/2099/)
  assert.match(
    lines[2]!,
    // Changes read in the order of the task's fields.
    /sửa cách kiểm tra, chuyển từ mốc 1\.0 sang 1\.1, dời hạn chót từ 24\/12\/2099 sang 31\/12\/2099/,
  )
  assert.match(lines[3]!, /bỏ khỏi mốc 1\.1, gỡ hết nhãn, bỏ hạn chót/)
})

test('filters by milestone, label and due date live in the URL and come back when it is reopened', async (t) => {
  const send = (url: string, payload: object) =>
    app.inject({ method: 'POST', url, payload, headers: { 'x-actor': 'me' } })
  await send('/api/projects', { id: 'FLT', name: 'Bộ lọc' })
  t.after(() => app.inject({ method: 'DELETE', url: '/api/projects/FLT' }))
  for (const name of ['1.0', '1.1']) await send('/api/projects/FLT/milestones', { name })
  for (const name of ['ui', 'bug', 'docs']) await send('/api/projects/FLT/labels', { name })
  await send('/api/projects/FLT/tasks', { title: 'Nút lưu', milestone: '1.0', labels: ['ui'], dueDate: '2020-01-01' })
  await send('/api/projects/FLT/tasks', { title: 'Lỗi tải', milestone: '1.1', labels: ['bug'] })
  await send('/api/projects/FLT/tasks', {
    title: 'Viết hướng dẫn',
    labels: ['docs'],
    dueDate: '2099-01-01',
    status: 'done',
  })
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 } })
  t.after(() => page.close())
  const shown = async () =>
    (await page.locator('[data-task]').evaluateAll((cards) => cards.map((c) => c.getAttribute('data-task')))).toSorted()
  await page.goto(origin + '/#FLT')
  await page.locator('[data-task="FLT-3"]').waitFor()
  const heading = page.locator('header').filter({ has: page.getByRole('heading', { name: 'Bộ lọc', exact: true }) })
  await heading.getByText('1/3', { exact: true }).waitFor()
  const progress = heading.getByRole('progressbar', { name: 'Tiến độ hoàn tất' })
  assert.equal(await progress.getAttribute('aria-valuenow'), '1')
  assert.equal(await progress.getAttribute('aria-valuemax'), '3')
  assert.match((await progress.getAttribute('aria-valuetext')) ?? '', /33\s*%/)

  await page.getByRole('button', { name: /Bộ lọc/ }).click()
  const menu = page.getByRole('dialog', { name: 'Bộ lọc công việc' })
  await menu.getByRole('button', { name: 'ui' }).click()
  await menu.getByRole('button', { name: 'bug' }).click()
  await page.locator('[data-task="FLT-3"]').waitFor({ state: 'detached' })
  assert.deepEqual(await shown(), ['FLT-1', 'FLT-2'])
  await menu.getByRole('combobox', { name: 'Mốc' }).click()
  await page.getByRole('option', { name: '1.1', exact: true }).click()
  await page.locator('[data-task="FLT-1"]').waitFor({ state: 'detached' })
  assert.deepEqual(await shown(), ['FLT-2'])
  await heading.getByText('Hiển thị 1/3', { exact: true }).waitFor()
  // The one visible task is open. The bar still represents the whole project.
  assert.equal(await progress.getAttribute('aria-valuenow'), '1')
  assert.equal(await progress.getAttribute('aria-valuemax'), '3')
  await menu.getByRole('button', { name: 'Xong' }).click()
  assert.equal(new URL(page.url()).search, '?m=1.1&l=ui%2Cbug')
  await page.getByRole('button', { name: 'Bộ lọc 2', exact: true }).waitFor()

  // Each scope has its own tab, ordering and filters, including after reloading.
  await page.getByRole('tab', { name: 'Danh sách' }).click()
  await page.getByRole('button', { name: 'Ưu tiên', exact: true }).click()
  await page.getByRole('link', { name: 'VibeBoard, tất cả công việc' }).click()
  await page.getByRole('tab', { name: /Kanban/, selected: true }).waitFor()
  assert.equal(new URL(page.url()).search, '')
  await page.goBack()
  await page.getByRole('tab', { name: 'Danh sách', selected: true }).waitFor()
  await page.locator('th[aria-sort="descending"]').waitFor()
  assert.equal(new URL(page.url()).search, '?m=1.1&l=ui%2Cbug')
  await page.reload()
  await page.getByRole('tab', { name: 'Danh sách', selected: true }).waitFor()
  await page.getByRole('tab', { name: /Kanban/ }).click()

  // Reopening a filtered URL brings the same view back; the search finds label and milestone names.
  await page.goto(origin + '/?due=overdue&q=ui#FLT')
  await page.locator('[data-task="FLT-1"]').waitFor()
  assert.deepEqual(await shown(), ['FLT-1'])
  assert.equal(await page.getByRole('searchbox', { name: 'Tìm công việc' }).inputValue(), 'ui')
  await page.goto(origin + '/?due=week#FLT')
  await page.getByText('Không tìm thấy công việc phù hợp').waitFor()
  await page.getByRole('button', { name: 'Xóa tìm kiếm và bộ lọc' }).click()
  await page.locator('[data-task="FLT-3"]').waitFor()
  assert.equal(new URL(page.url()).search, '')
  await page.goto(origin + '/?m=none#FLT')
  await page.locator('[data-task="FLT-3"]').waitFor()
  assert.deepEqual(await shown(), ['FLT-3'])
  await page.goto(origin + '/?q=1.1#FLT')
  await page.locator('[data-task="FLT-2"]').waitFor()
  assert.deepEqual(await shown(), ['FLT-2'])
})

test('project settings export a project to JSON and import it into an empty one after a preview', async (t) => {
  const send = (url: string, payload: object) =>
    app.inject({ method: 'POST', url, payload, headers: { 'x-actor': 'me' } })
  await send('/api/projects', { id: 'EXP', name: 'Xuất' })
  await send('/api/projects', { id: 'IMP', name: 'Nhập' })
  t.after(async () => {
    await app.inject({ method: 'DELETE', url: '/api/projects/EXP' })
    await app.inject({ method: 'DELETE', url: '/api/projects/IMP' })
  })
  await send('/api/projects/EXP/milestones', { name: '2.0' })
  await send('/api/projects/EXP/labels', { name: 'api' })
  await send('/api/projects/EXP/tasks', { title: 'Việc đầu', milestone: '2.0', labels: ['api'] })
  await send('/api/projects/EXP/tasks', { title: 'Việc sau', status: 'done' })
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 }, acceptDownloads: true })
  t.after(() => page.close())

  await page.goto(origin + '/#EXP')
  await page.getByRole('button', { name: 'Cài đặt dự án' }).click()
  const settings = page.getByRole('dialog', { name: 'Cài đặt dự án' })
  await settings.getByRole('button', { name: /^Nhập và xuất/ }).click()
  // A project with tasks can be exported but not imported into.
  assert.equal(await settings.getByRole('button', { name: 'Nhập JSON' }).isDisabled(), true)
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    settings.getByRole('link', { name: 'Xuất JSON' }).click(),
  ])
  assert.match(download.suggestedFilename(), /^vibeboard-EXP-\d{4}-\d{2}-\d{2}\.json$/)
  // Keep the name the browser suggests, as a user's download would.
  const file = join(await mkdtemp(join(tmpdir(), 'vibeboard-')), download.suggestedFilename())
  await download.saveAs(file)

  await page.goto(origin + '/#IMP')
  await page.getByRole('button', { name: 'Cài đặt dự án' }).click()
  const target = page.getByRole('dialog', { name: 'Cài đặt dự án' })
  await target.getByRole('button', { name: /^Nhập và xuất/ }).click()
  const chooser = page.waitForEvent('filechooser')
  await target.getByRole('button', { name: 'Nhập JSON' }).click()
  await (await chooser).setFiles(file)
  const preview = target.getByRole('status').filter({ hasText: 'vibeboard-EXP' })
  await preview.waitFor()
  const counts = await preview.locator('dl > div').allInnerTexts()
  assert.deepEqual(
    counts.map((text) => text.replace(/\s+/g, ' ')),
    ['2 công việc', '1 mốc', '1 nhãn'],
  )
  await preview.getByRole('button', { name: 'Nhập 2 công việc' }).click()
  await page.getByText('Đã nhập 2 công việc.').waitFor()
  await page.locator('[data-task="IMP-1"]').getByText('Việc đầu').waitFor()
  await page.locator('[data-task="IMP-2"]').getByText('Việc sau').waitFor()
  const imported = (await app.inject('/api/tasks/IMP-1')).json()
  assert.deepEqual([imported.milestone, imported.labels], ['2.0', ['api']])
  assert.equal((await app.inject('/api/tasks/IMP-2')).json().status, 'done')

  // A file that is not an export is refused before anything is sent.
  await send('/api/projects', { id: 'BADF', name: 'Tệp sai' })
  t.after(() => app.inject({ method: 'DELETE', url: '/api/projects/BADF' }))
  await page.goto(origin + '/#BADF')
  await page.getByRole('button', { name: 'Cài đặt dự án' }).click()
  const bad = page.getByRole('dialog', { name: 'Cài đặt dự án' })
  await bad.getByRole('button', { name: /^Nhập và xuất/ }).click()
  const badChooser = page.waitForEvent('filechooser')
  await bad.getByRole('button', { name: 'Nhập JSON' }).click()
  await (
    await badChooser
  ).setFiles({ name: 'ghi-chu.json', mimeType: 'application/json', buffer: Buffer.from('{"a":1}') })
  await bad.getByText(/ghi-chu\.json chưa đúng dạng bản xuất VibeBoard/).waitFor()
})

test('several Agents share one compact header count, with busy Agents first and expandable sessions', async (t) => {
  await app.inject({ method: 'POST', url: '/api/projects', payload: { id: 'MANY', name: 'Nhiều Agent' } })
  t.after(() => app.inject({ method: 'DELETE', url: '/api/projects/MANY' }))
  for (const title of ['Một', 'Hai'])
    await app.inject({ method: 'POST', url: '/api/projects/MANY/tasks', payload: { title } })
  const sessions: [string, string][] = [
    ['zeta', '/work/zeta'],
    ['claude', '/work/site'],
    ['claude', '/work/docs'],
    ['codex', '/work/site'],
    ['cursor', '/work/app'],
  ]
  for (const [actor, cwd] of sessions) {
    const sessionId = crypto.randomUUID()
    await app.inject({
      method: 'POST',
      url: '/api/agents/heartbeat',
      payload: { sessionId, client: actor + '-cli', cwd },
      headers: { 'x-actor': actor },
    })
    t.after(() => app.inject({ method: 'DELETE', url: '/api/agents/' + sessionId }))
  }
  const take = (id: string, actor: string) =>
    app.inject({
      method: 'PATCH',
      url: '/api/tasks/' + id,
      payload: { status: 'in_progress', assignee: 'agent' },
      headers: { 'x-actor': actor },
    })
  await take('MANY-1', 'codex')
  await take('MANY-2', 'claude')
  const page = await browser.newPage({ viewport: { width: 320, height: 568 }, reducedMotion: 'reduce' })
  t.after(() => page.close())
  await page.goto(origin + '/#MANY')
  const status = page.getByRole('button', { name: 'Trạng thái Agent: 4 Agent · 2 đang làm' })
  await status.waitFor()
  assert.equal(await status.locator('[data-agent-avatar]').count(), 0)
  assert.equal(await status.locator('[data-agent-count]').textContent(), '2')
  assert.equal((await status.boundingBox())!.width, 32)
  assert.equal(await status.evaluate((el) => el.closest('header')!.getBoundingClientRect().height), 48)
  assert.deepEqual(await findClippedControls(page, 'header:has([data-agent-count])'), [])

  await status.click()
  const panel = page.getByRole('dialog', { name: 'Agent' })
  await panel.getByText('4 kết nối').waitFor()
  const rows = panel.locator('[data-agent]')
  assert.deepEqual(await rows.evaluateAll((els) => els.map((el) => el.getAttribute('data-agent'))), [
    'claude',
    'codex',
    'cursor',
    'zeta',
  ])
  const claude = rows.filter({ has: page.locator('[data-agent-avatar="claude"]') }).first()
  assert.equal(await claude.locator('img').getAttribute('data-agent-logo'), 'claudecode-color')
  assert.equal(await rows.nth(1).locator('img').getAttribute('data-agent-logo'), 'codex-color')
  assert.equal(await rows.nth(2).locator('img').getAttribute('data-agent-logo'), 'cursor')
  const codex = panel.locator('[data-agent-avatar="codex"]')
  assert.match((await codex.locator('img').getAttribute('src'))!, /codex-idle/)
  assert.match((await codex.locator('source').getAttribute('srcset'))!, /codex-working/)
  await rows.last().locator('[data-agent-avatar="zeta"] svg').waitFor()
  const disclosure = claude.getByRole('button', { name: '2 phiên của claude' })
  assert.equal(await disclosure.getAttribute('aria-expanded'), 'false')
  await rows.last().getByText('Chờ việc').waitFor()
  await disclosure.click()
  await claude.getByText('/work/docs').waitFor()
  await claude.getByText('/work/site').waitFor()
  const box = await panel.boundingBox()
  assert(box && box.x >= 0 && box.x + box.width <= 320 && box.y >= 0 && box.y + box.height <= 568, JSON.stringify(box))

  // The same bare mark identifies the Agent on its card and inside its session row.
  assert.equal(await page.locator('[data-task="MANY-2"] img[data-agent-logo="claudecode-color"]').count(), 1)
  const logoFrames = await page.locator('[data-agent-avatar]:has(img)').evaluateAll((elements) =>
    elements.map((element) => ({
      background: getComputedStyle(element).backgroundColor,
      shadow: getComputedStyle(element).boxShadow,
    })),
  )
  assert(logoFrames.length > 2)
  assert(logoFrames.every((frame) => frame.background === 'rgba(0, 0, 0, 0)' && frame.shadow === 'none'))
  await claude.getByRole('button', { name: /đang làm MANY-2/ }).click()
  await page.getByRole('dialog', { name: 'Hai' }).waitFor()
  await page.keyboard.press('Escape')
  await page.getByRole('dialog', { name: 'Hai' }).waitFor({ state: 'hidden' })
  await app.inject({
    method: 'POST',
    url: '/api/tasks/MANY-2/comments',
    headers: { 'x-actor': 'claude' },
    payload: { body: 'Chọn cách nào?', question: true, options: ['A', 'B'] },
  })
  await page.evaluate(() => window.dispatchEvent(new Event('focus')))
  const waiting = page.getByRole('button', { name: 'Trạng thái Agent: 4 Agent · 1 đang làm' })
  await waiting.waitFor()
  assert.equal(await waiting.locator('[data-agent-count]').textContent(), '1')
  assert.equal((await waiting.boundingBox())!.width, 32)
  assert.deepEqual(await findClippedControls(page, 'header:has([data-agent-count])'), [])
})

test('results and verify steps show as Markdown and copy with their formatting', async (t) => {
  const result = [
    '## Đã làm',
    '- Thêm trang **giá**',
    '- Sửa lỗi `npm test`',
    'Dòng thứ hai của cùng một đoạn',
    '',
    '| Lệnh | Kết quả |',
    '| --- | --- |',
    '| pnpm test | qua |',
    '',
    '```sh',
    'pnpm build',
    '```',
    '',
    'Xem [PR](https://example.com/pr/1).',
  ].join('\n')
  const me = { 'x-actor': 'me' }
  await app.inject({ method: 'POST', url: '/api/projects', payload: { id: 'RICH', name: 'Định dạng' }, headers: me })
  t.after(() => app.inject({ method: 'DELETE', url: '/api/projects/RICH' }))
  await app.inject({ method: 'POST', url: '/api/projects/RICH/tasks', payload: { title: 'Trang giá' }, headers: me })
  await app.inject({
    method: 'PATCH',
    url: '/api/tasks/RICH-1',
    payload: { status: 'review', result, verify: '1. Mở **Giá**\n2. Bấm *Mua*' },
    headers: { 'x-actor': 'codex' },
  })
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 } })
  await context.grantPermissions(['clipboard-read', 'clipboard-write'], { origin })
  const page = await context.newPage()
  t.after(() => context.close())
  await page.goto(origin + '/#review')
  const item = page.locator('article').filter({ hasText: 'Trang giá' })
  const text = item.locator('.rich-text').first()
  await text.getByRole('heading', { name: 'Đã làm' }).waitFor()
  assert.equal(await text.locator('li').count(), 2)
  assert.equal(await text.locator('strong').innerText(), 'giá')
  assert.equal(await text.locator('code').first().innerText(), 'npm test')
  await text.getByRole('region', { name: 'Bảng' }).getByRole('cell', { name: 'qua' }).waitFor()
  assert.equal(await text.getByRole('link', { name: 'PR' }).getAttribute('target'), '_blank')
  // A single line break stays a break instead of running into the line before.
  const paragraph = await text
    .locator('li')
    .last()
    .evaluate((el) => getComputedStyle(el).whiteSpace)
  assert.equal(paragraph, 'pre-line')
  await item.getByRole('button', { name: 'Cách kiểm tra', exact: true }).click()
  await item.locator('.rich-text').nth(1).locator('ol > li').last().waitFor()
  assert.equal(await item.locator('.rich-text').nth(1).locator('ol > li').count(), 2)

  await item.getByRole('button', { name: 'Sao chép kết quả' }).click()
  await item.getByRole('button', { name: 'Sao chép kết quả' }).getByText('Đã sao chép').waitFor()
  const copied = await page.evaluate(async () => {
    const [entry] = await navigator.clipboard.read()
    return {
      html: await (await entry!.getType('text/html')).text(),
      plain: await (await entry!.getType('text/plain')).text(),
    }
  })
  assert.equal(copied.plain, result)
  assert.match(copied.html, /<h4>Đã làm<\/h4>/)
  assert.match(copied.html, /<table>/)
  // Code blocks keep their text, one span per line.
  assert.match(copied.html, /<pre><code>pnpm build<\/code><\/pre>/)
  // Nothing of the app's own markup goes along: no code block header, buttons, classes or data attributes.
  assert.doesNotMatch(copied.html, /class=|data-|<button|Shell/)

  // The task detail shows the same, with its own copy buttons.
  await item.getByRole('button', { name: 'Trang giá' }).click()
  const detail = page.getByRole('dialog', { name: 'Trang giá' })
  await detail.getByRole('heading', { name: 'Đã làm' }).waitFor()
  await detail.getByRole('button', { name: 'Sao chép cách kiểm tra' }).waitFor()
  await page.screenshot({ path: '/private/tmp/claude-501/s/477634460655/scratchpad/ui/rich-detail.png' })
  await page.keyboard.press('Escape')
  await item.scrollIntoViewIfNeeded()
  await item.screenshot({ path: '/private/tmp/claude-501/s/477634460655/scratchpad/ui/rich-inbox.png' })
})

test('a wide table or long code line scrolls inside its own box, never the whole panel or inbox', async (t) => {
  const columns = ['Chế độ', 'Đầu vào', 'Có âm đầu', 'Tạo xong', 'Thời lượng âm thanh', 'RTF', 'Ghi chú dài']
  const result = [
    '| ' + columns.join(' | ') + ' |',
    '|' + columns.map(() => ' --- ').join('|') + '|',
    '| Streaming | Đoạn dài | 541 ms | 8,55 s | 12,40 s | 0,689 | trung vị 5 lượt |',
    '',
    '```bash',
    'export HF_HOME="$HOME/CHO-1/hf-cache" HF_HUB_OFFLINE=1 && ../tools/uv run --frozen --no-sync python ../benchmark.py stream',
    '```',
  ].join('\n')
  const me = { 'x-actor': 'me' }
  await app.inject({ method: 'POST', url: '/api/projects', payload: { id: 'WIDE', name: 'Rộng' }, headers: me })
  t.after(() => app.inject({ method: 'DELETE', url: '/api/projects/WIDE' }))
  await app.inject({ method: 'POST', url: '/api/projects/WIDE/tasks', payload: { title: 'Đo độ trễ' }, headers: me })
  await app.inject({
    method: 'PATCH',
    url: '/api/tasks/WIDE-1',
    payload: { status: 'review', result },
    headers: { 'x-actor': 'codex' },
  })
  const page = await browser.newPage({ viewport: { width: 390, height: 800 }, reducedMotion: 'reduce' })
  t.after(() => page.close())
  // Every element that scrolls sideways, besides the table and code boxes meant to.
  const sideways = (root: string) =>
    page.locator(root).evaluate((el) =>
      [el, ...el.querySelectorAll('*')]
        .filter((node) => node.scrollWidth > node.clientWidth + 1 && getComputedStyle(node).overflowX !== 'visible')
        .filter((node) => !node.matches('.rich-table, pre, .sr-only'))
        .map((node) => node.className.toString()),
    )

  await page.goto(origin + '/#review')
  const item = page.locator('article').filter({ hasText: 'Đo độ trễ' })
  await item.getByRole('region', { name: 'Bảng' }).waitFor()
  assert.deepEqual(await sideways('[aria-label="Công việc chờ duyệt"]'), [])
  assert.ok(await item.locator('.rich-table').evaluate((el) => el.scrollWidth > el.clientWidth))

  await item.getByRole('button', { name: 'Đo độ trễ' }).click()
  const detail = page.getByRole('dialog', { name: 'Đo độ trễ' })
  await detail.getByRole('region', { name: 'Bảng' }).waitFor()
  assert.deepEqual(await sideways('[role="dialog"]'), [])
  const panel = await detail.boundingBox()
  const code = await detail.locator('pre').boundingBox()
  assert.ok(code!.x + code!.width <= panel!.x + panel!.width + 1, 'the code box stays inside the panel')
})

test('cards can be reordered in a lane and dropped between two cards of another, with a line showing where', async (t) => {
  const me = { 'x-actor': 'me' }
  await app.inject({ method: 'POST', url: '/api/projects', payload: { id: 'SORT', name: 'Sắp xếp' }, headers: me })
  t.after(() => app.inject({ method: 'DELETE', url: '/api/projects/SORT' }))
  for (const title of ['Một', 'Hai', 'Ba']) {
    await app.inject({ method: 'POST', url: '/api/projects/SORT/tasks', payload: { title }, headers: me })
  }
  for (const id of ['SORT-1', 'SORT-2'])
    await app.inject({ method: 'PATCH', url: '/api/tasks/' + id, payload: { status: 'in_progress' }, headers: me })
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } })
  t.after(() => page.close())
  await page.goto(origin + '/#SORT')
  const order = (lane: string) =>
    page
      .locator(`[data-lane="${lane}"] [data-card-slot]`)
      .evaluateAll((slots) => slots.map((slot) => slot.getAttribute('data-card-slot')))
  await page.locator('[data-task="SORT-3"]').waitFor()
  assert.deepEqual(await order('in_progress'), ['SORT-2', 'SORT-1'])

  /** Picks up `id` by its handle and lets go just above or below the middle of card `over`. */
  async function dragOnto(id: string, over: string, half: 'top' | 'bottom') {
    const card = page.locator(`[data-task="${id}"]`)
    await card.hover()
    const handle = await grip(card)
    const target = await page.locator(`[data-card-slot="${over}"]`).boundingBox()
    assert(handle && target)
    const x = handle.x + handle.width / 2
    const y = handle.y + handle.height / 2
    await page.mouse.move(x, y)
    await page.mouse.down()
    await page.mouse.move(x + 18, y, { steps: 4 })
    await page.locator('[data-dnd-dragging]').waitFor()
    const dy = half === 'top' ? target.height * 0.25 : target.height * 0.75
    await page.mouse.move(target.x + target.width / 2, target.y + dy, { steps: 16 })
    await page.locator('[data-drop-line]').waitFor()
    await page.mouse.up()
  }

  // Within a lane: the top card goes below the other.
  await dragOnto('SORT-2', 'SORT-1', 'bottom')
  await page.waitForFunction(
    () =>
      [...document.querySelectorAll('[data-lane="in_progress"] [data-card-slot]')]
        .map((slot) => slot.getAttribute('data-card-slot'))
        .join() === 'SORT-1,SORT-2',
  )
  assert.equal(await page.locator('[data-drop-line]').count(), 0)
  await page.waitForFunction(async () => {
    const tasks = await (await fetch('/api/projects/SORT/tasks?status=in_progress')).json()
    return tasks.toSorted((a: { rank: number }, b: { rank: number }) => a.rank - b.rank)[0].id === 'SORT-1'
  })
  // A move inside the lane is no new version and no toast about a lane change.
  assert.equal((await app.inject('/api/tasks/SORT-2')).json().version, 2)
  assert.equal(await page.getByText('đã chuyển sang').count(), 0)

  // Into the middle of another lane.
  await dragOnto('SORT-3', 'SORT-2', 'top')
  await page.waitForFunction(
    () =>
      [...document.querySelectorAll('[data-lane="in_progress"] [data-card-slot]')]
        .map((slot) => slot.getAttribute('data-card-slot'))
        .join() === 'SORT-1,SORT-3,SORT-2',
  )
  await page.getByText('SORT-3 đã chuyển sang Đang làm.').waitFor()
  // Reloading shows the saved order.
  await page.reload()
  await page.locator('[data-task="SORT-3"]').waitFor()
  assert.deepEqual(await order('in_progress'), ['SORT-1', 'SORT-3', 'SORT-2'])
})

test('a form with unsaved input asks before closing; an untouched one closes at once', async (t) => {
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 }, reducedMotion: 'reduce' })
  t.after(() => page.close())
  await page.goto(origin + '/#VB')
  const form = page.getByRole('dialog', { name: 'Thêm công việc' })
  const ask = page.getByRole('dialog', { name: 'Bỏ thay đổi chưa lưu?' })

  // Untouched: Escape closes without asking.
  await page.getByRole('button', { name: 'Thêm công việc' }).first().click()
  await form.waitFor()
  await page.keyboard.press('Escape')
  await form.waitFor({ state: 'hidden' })
  assert.equal(await ask.count(), 0)

  // Typed into: Escape, the close button and "Hủy" all ask; keeping edits leaves the text where it was.
  await page.getByRole('button', { name: 'Thêm công việc' }).first().click()
  await form.getByRole('textbox', { name: 'Tiêu đề' }).fill('Việc đang nhập dở')
  await page.keyboard.press('Escape')
  await ask.waitFor()
  const cancel = form.getByRole('button', { name: 'Hủy', exact: true })
  await cancel.waitFor()
  await page.waitForFunction(() => {
    const trigger = document.querySelector('[data-slot="popover-trigger"][aria-expanded=true]')
    const popup = document.querySelector('[data-slot="popover-content"][data-side="top"]')
    if (!trigger || !popup) return false
    const anchor = trigger.getBoundingClientRect()
    const box = popup.getBoundingClientRect()
    return box.bottom <= anchor.top && box.left <= anchor.right && box.right >= anchor.left
  })
  assert.equal(await page.getByRole('alertdialog').count(), 0)
  assert.equal(
    await ask.getByRole('button', { name: 'Tiếp tục sửa' }).evaluate((el) => el === document.activeElement),
    true,
  )
  await page.keyboard.press('Escape')
  await ask.waitFor({ state: 'hidden' })
  const draft = form.getByRole('textbox', { name: 'Tiêu đề' })
  await page.waitForFunction((el) => el === document.activeElement, await draft.elementHandle())
  assert.equal(await draft.inputValue(), 'Việc đang nhập dở')
  // A backdrop click also asks. The same actions remain in view in a narrow drawer.
  await page.mouse.click(24, 64)
  await ask.waitFor()
  await page.setViewportSize({ width: 320, height: 568 })
  // Floating UI repositions on the next layout frame after the viewport changes.
  await page.waitForFunction(
    (el) => {
      const box = el.getBoundingClientRect()
      return box.left >= 0 && box.right <= innerWidth && box.bottom <= innerHeight
    },
    await ask.elementHandle(),
  )
  await ask.getByRole('button', { name: 'Tiếp tục sửa' }).click()
  await ask.waitFor({ state: 'hidden' })
  await form.getByRole('button', { name: 'Hủy' }).click()
  await ask.waitFor()
  await ask.getByRole('button', { name: 'Tiếp tục sửa' }).click()
  await ask.waitFor({ state: 'hidden' })
  await form
    .getByRole('button', { name: 'Close' })
    .or(form.getByRole('button', { name: 'Đóng' }))
    .first()
    .click()
  await ask.waitFor()
  await ask.getByRole('button', { name: 'Bỏ thay đổi' }).click()
  await form.waitFor({ state: 'hidden' })

  // Editing an existing task: putting the old value back counts as untouched.
  await page.locator('[data-task="VB-1"] .task-title').click()
  await page.getByRole('button', { name: 'Chỉnh sửa' }).click()
  const edit = page.getByRole('dialog', { name: 'Chỉnh sửa công việc' })
  const title = edit.getByRole('textbox', { name: 'Tiêu đề' })
  const original = await title.inputValue()
  await title.fill(original + '!')
  await title.fill(original)
  await page.keyboard.press('Escape')
  await edit.waitFor({ state: 'hidden' })
  assert.equal(await ask.count(), 0)
})

test('a sparse task keeps the latest four events visible and older history reachable', async (t) => {
  await app.inject({ method: 'POST', url: '/api/projects', payload: { id: 'PAST', name: 'Lịch sử' } })
  t.after(() => app.inject({ method: 'DELETE', url: '/api/projects/PAST' }))
  await app.inject({ method: 'POST', url: '/api/projects/PAST/tasks', payload: { title: 'Rà lại bản nháp' } })
  for (let i = 1; i <= 5; i++) {
    await app.inject({ method: 'POST', url: '/api/tasks/PAST-1/comments', payload: { body: 'Ghi chú ' + i } })
  }
  const page = await browser.newPage({ viewport: { width: 320, height: 640 }, reducedMotion: 'reduce' })
  t.after(() => page.close())
  await page.goto(origin + '/#PAST')
  await page.locator('[data-task="PAST-1"] .task-title').click()
  const detail = page.getByRole('dialog')
  const more = detail.getByRole('button', { name: 'Xem 2 hoạt động trước' })
  await more.waitFor()
  assert.equal(await detail.locator('.activity-list li').count(), 4)
  assert.equal(await detail.locator('dt').filter({ hasText: /^Mốc$/ }).count(), 0)
  await detail.getByText('Ghi chú 5').waitFor()
  await more.focus()
  await page.keyboard.press('Space')
  const oldest = detail.getByText('Ghi chú 1')
  await oldest.waitFor()
  assert.equal(await detail.locator('.activity-list li').count(), 6)
  await page.keyboard.press('Enter')
  await oldest.waitFor({ state: 'detached' })
  assert.equal(await more.evaluate((button) => document.activeElement === button), true)
  assert.equal(await detail.locator('.activity-list li').count(), 4)
})

test('dropping the bottom card of a tall lane preserves title wrapping in untouched lanes', async (t) => {
  await app.inject({ method: 'POST', url: '/api/projects', payload: { id: 'WRAP', name: 'Chiều rộng cột' } })
  t.after(() => app.inject({ method: 'DELETE', url: '/api/projects/WRAP' }))
  const add = (title: string, status: string) =>
    app.inject({ method: 'POST', url: '/api/projects/WRAP/tasks', payload: { title, status } })
  await add('Thẻ ở cuối cột', 'in_progress')
  await add('Theo dõi cập nhật công việc mới', 'todo')
  for (let i = 0; i < 5; i++) await add('Công việc đang thực hiện số ' + i, 'in_progress')

  // Headless Chrome normally hides scrollbars, masking the transient loss of column width.
  const classic = await chromium.launch({
    channel: 'chrome',
    ignoreDefaultArgs: ['--hide-scrollbars'],
    args: ['--disable-features=OverlayScrollbar'],
  })
  t.after(() => classic.close())
  const page = await classic.newPage({ viewport: { width: 1402, height: 850 }, reducedMotion: 'no-preference' })
  await page.goto(origin + '/#WRAP')
  const task = page.locator('[data-task="WRAP-1"]')
  await task.waitFor()
  await page.addStyleTag({ content: '.board-grid::-webkit-scrollbar { width: 16px; height: 12px; }' })
  await page.evaluate(() => document.fonts.ready)
  await task.scrollIntoViewIfNeeded()
  const title = page.locator('[data-task="WRAP-2"] .task-title')
  const geometry = await title.evaluateHandle((el) => {
    const lane = el.closest<HTMLElement>('[data-lane]')!
    const initial = [lane.clientWidth, el.clientHeight]
    const changes: number[][] = []
    const observer = new ResizeObserver(() => {
      if (lane.clientWidth !== initial[0] || el.clientHeight !== initial[1])
        changes.push([lane.clientWidth, el.clientHeight])
    })
    observer.observe(lane)
    observer.observe(el)
    return { changes, observer }
  })

  const from = (await task.boundingBox())!
  const target = page.locator('[data-lane="done"]')
  const dest = (await target.boundingBox())!
  await page.mouse.move(from.x + 32, from.y + 25)
  await page.mouse.down()
  await page.mouse.move(from.x + 48, from.y + 25, { steps: 4 })
  await page.locator('[data-dnd-dragging]').waitFor()
  await page.mouse.move(dest.x + 80, Math.min(800, dest.y + dest.height - 5), { steps: 16 })
  await page.locator('[data-lane="done"][data-over="true"]').waitFor()
  await page.mouse.up()
  const landed = target.locator('[data-card-slot="WRAP-1"]')
  await landed.waitFor()
  await landed.evaluate((slot) => Promise.allSettled(slot.getAnimations().map((animation) => animation.finished)))
  const changes = await geometry.evaluate(({ changes, observer }) => {
    observer.disconnect()
    return changes
  })
  assert.deepEqual(changes, [], 'the width of Cần làm and the height of its title stay fixed')
})

test('the discard popover finishes leaving before the parent sheet or dialog starts its exit', async (t) => {
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } })
  t.after(() => page.close())
  await page.goto(origin + '/#VB')
  for (const reducedMotion of ['no-preference', 'reduce'] as const) {
    await page.emulateMedia({ reducedMotion })
    for (const [launcher, label, field] of [
      ['Thêm công việc', 'Thêm công việc', 'Tiêu đề'],
      ['Thêm dự án', 'Tạo dự án', 'Tên dự án'],
    ] as const) {
      const trigger = page.getByRole('button', { name: launcher, exact: true }).first()
      await trigger.click()
      const editor = page.getByRole('dialog', { name: label })
      await editor.getByRole('textbox', { name: field }).fill('Bản nháp')
      await editor.getByRole('button', { name: 'Hủy', exact: true }).click()
      const popover = page.getByRole('dialog', { name: 'Bỏ thay đổi chưa lưu?' })
      assert.equal(await popover.locator('svg').count(), 0)
      const discard = popover.getByRole('button', { name: 'Bỏ thay đổi' })
      await discard.focus()
      await page.waitForFunction(() =>
        [...document.querySelectorAll('[role="dialog"]')].every((el) => getComputedStyle(el).opacity === '1'),
      )
      const frames = await discard.evaluate(async (button) => {
        if (!(button instanceof HTMLButtonElement)) throw new Error('Missing discard button')
        const popup = button.closest('[role="dialog"]')!
        const parent = document.querySelector<HTMLElement>('[data-slot="sheet-content"],[data-slot="dialog-content"]')!
        let popoverExit = false,
          parentExit = false,
          overlap = false,
          maxSlide = 0
        const sample = () => {
          if (popup.isConnected) {
            popoverExit ||= Number(getComputedStyle(popup).opacity) < 0.99
            overlap ||= parent.inert || !parent.isConnected || Number(getComputedStyle(parent).opacity) < 0.99
          } else if (parent.isConnected) {
            parentExit ||= Number(getComputedStyle(parent).opacity) < 0.99
            const transform = getComputedStyle(parent).transform
            if (transform !== 'none') maxSlide = Math.max(maxSlide, new DOMMatrixReadOnly(transform).m41)
          }
        }
        // Catch a premature change on the same frame as well as intermediate animation frames.
        const observer = new MutationObserver(sample)
        observer.observe(parent, { attributes: true })
        button.click()
        await new Promise<void>((resolve, reject) => {
          const started = performance.now()
          let retried = false
          const frame = () => {
            sample()
            if (!retried && popoverExit) {
              retried = true
              parent.querySelector<HTMLButtonElement>('[data-slot="sheet-close"],[data-slot="dialog-close"]')?.click()
            }
            if (!parent.isConnected) resolve()
            else if (performance.now() - started > 5000) reject(new Error('Editor failed to finish its exit'))
            else requestAnimationFrame(frame)
          }
          requestAnimationFrame(frame)
        })
        observer.disconnect()
        return { popoverExit, parentExit, overlap, maxSlide }
      })
      assert.equal(frames.popoverExit, true, 'the popover played its exit')
      assert.equal(frames.parentExit, true, 'the parent then played its exit')
      assert.equal(frames.overlap, false, 'the parent stayed fully open while the popover was mounted')
      if (label === 'Thêm công việc') {
        if (reducedMotion === 'no-preference') assert.ok(frames.maxSlide > 4, 'the sheet slid toward the right edge')
        else assert.ok(frames.maxSlide < 1, 'reduced motion retained the sheet position')
      }
      await page.waitForFunction((el) => el === document.activeElement, await trigger.elementHandle())
    }
  }
})

test('collapsing "Cách kiểm tra" in the inbox shrinks the grey box smoothly to the end, without a last-frame jump', async (t) => {
  await app.inject({
    method: 'POST',
    url: '/api/projects',
    payload: { id: 'FOLD', name: 'Thu gọn' },
    headers: { 'x-actor': 'me' },
  })
  t.after(() => app.inject({ method: 'DELETE', url: '/api/projects/FOLD' }))
  await app.inject({
    method: 'POST',
    url: '/api/projects/FOLD/tasks',
    payload: { title: 'Gập mở' },
    headers: { 'x-actor': 'me' },
  })
  await app.inject({
    method: 'PATCH',
    url: '/api/tasks/FOLD-1',
    payload: { status: 'review', result: 'Xong.', verify: '1. Mở trang\n2. Bấm nút\n3. Thấy kết quả' },
    headers: { 'x-actor': 'codex' },
  })
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 } })
  t.after(() => page.close())
  await page.goto(origin + '/#review')
  const item = page.locator('article').filter({ hasText: 'Gập mở' })
  const trigger = item.getByRole('button', { name: 'Cách kiểm tra', exact: true })
  await trigger.click()
  await item.getByText('Thấy kết quả').waitFor()
  await page.waitForTimeout(1000)
  // Sample the grey box's height on every frame while it closes.
  await item.evaluate((article) => {
    const box = article.querySelector('.rounded-lg.bg-muted\\/60')!
    const heights: number[] = ((window as unknown as { heights: number[] }).heights = [])
    const start = performance.now()
    const tick = () => {
      heights.push(box.getBoundingClientRect().height)
      if (performance.now() - start < 1300) requestAnimationFrame(tick)
    }
    requestAnimationFrame(tick)
  })
  await trigger.click()
  await page.waitForTimeout(1400)
  const heights = await page.evaluate(() => (window as unknown as { heights: number[] }).heights)
  const steps = heights
    .slice(1)
    .map((h, i) => h - heights[i]!)
    .filter((d) => Math.abs(d) > 0.05)
  assert.ok(steps.length > 3, 'the box animates')
  assert.ok(
    steps.every((d) => d < 0),
    'it only shrinks',
  )
  assert.ok(Math.abs(steps.at(-1)!) <= 2, `the last frame moves ${steps.at(-1)}px`)
})

test('a card an Agent creates or moves keeps its border while it lights up', async (t) => {
  const me = { 'x-actor': 'me' }
  await app.inject({ method: 'POST', url: '/api/projects', payload: { id: 'EDGE', name: 'Viền thẻ' }, headers: me })
  t.after(() => app.inject({ method: 'DELETE', url: '/api/projects/EDGE' }))
  for (const title of ['Một', 'Hai'])
    await app.inject({ method: 'POST', url: '/api/projects/EDGE/tasks', payload: { title }, headers: me })
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } })
  t.after(() => page.close())
  await page.goto(origin + '/#EDGE')
  await page.locator('[data-task="EDGE-2"]').waitFor()
  await page.waitForTimeout(500)
  const ring = (id: string) => page.locator(`[data-task="${id}"]`).evaluate((el) => getComputedStyle(el).boxShadow)
  const plain = await ring('EDGE-2')

  // An Agent moves one card and creates another.
  const agent = { 'x-actor': 'codex' }
  await app.inject({ method: 'PATCH', url: '/api/tasks/EDGE-1', payload: { status: 'review' }, headers: agent })
  await app.inject({ method: 'POST', url: '/api/projects/EDGE/tasks', payload: { title: 'Ba' }, headers: agent })
  await page.evaluate(() => window.dispatchEvent(new Event('focus')))
  for (const id of ['EDGE-1', 'EDGE-3']) await page.locator(`[data-task="${id}"][data-flash]`).waitFor()
  // Early, midway and late in the 2.4 s light, the border is the one every card has.
  for (const wait of [50, 900, 900]) {
    await page.waitForTimeout(wait)
    for (const id of ['EDGE-1', 'EDGE-3']) assert.equal(await ring(id), plain, `${id} lost its border`)
  }
  assert.notEqual(
    await page.locator('[data-task="EDGE-1"]').evaluate((el) => getComputedStyle(el).animationName),
    'none',
    'the card still lights up',
  )
})

test('the inbox shows its buttons with the rest of each item, and a toast names its kind with a tinted animated icon', async (t) => {
  await app.inject({
    method: 'POST',
    url: '/api/projects',
    payload: { id: 'KIND', name: 'Loại thông báo' },
    headers: { 'x-actor': 'me' },
  })
  t.after(() => app.inject({ method: 'DELETE', url: '/api/projects/KIND' }))
  await app.inject({
    method: 'POST',
    url: '/api/projects/KIND/tasks',
    payload: { title: 'Cần duyệt', status: 'review' },
    headers: { 'x-actor': 'codex' },
  })
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 } })
  t.after(() => page.close())
  // Sample the buttons' box from the first frames on: it must not grow in after the item.
  await page.addInitScript(() => {
    const heights: number[] = ((window as unknown as { heights: number[] }).heights = [])
    const start = performance.now()
    const tick = () => {
      const row = document.querySelector('article .action-row')
      if (row) heights.push(Math.round(row.parentElement!.parentElement!.getBoundingClientRect().height))
      if (performance.now() - start < 1500) requestAnimationFrame(tick)
    }
    requestAnimationFrame(tick)
  })
  await page.goto(origin + '/#review')
  const item = page.locator('article').filter({ hasText: 'Cần duyệt' })
  await item.getByRole('button', { name: 'Duyệt', exact: true }).waitFor()
  await page.waitForTimeout(1600)
  const heights = await page.evaluate(() => (window as unknown as { heights: number[] }).heights)
  const settled = heights.at(-1)!
  assert.ok(
    heights.filter((h) => h !== settled).length <= 2,
    `the buttons grew in: ${[...new Set(heights)].join(' → ')}`,
  )

  await item.getByRole('button', { name: 'Duyệt', exact: true }).click()
  const toast = page.locator('[data-slot="toast"]').filter({ hasText: 'Đã duyệt' })
  await toast.locator('[data-kind="success"]').waitFor()
  await toast.getByRole('img', { name: 'Thành công' }).waitFor()
  await toast.locator('[data-motion-icon="toastSuccess"] svg').waitFor()
  // The icon keeps moving for as long as the toast shows, well past one play of 1.5 s.
  await toast.hover()
  await page.waitForTimeout(2000)
  const icon = toast.locator('[data-motion-icon="toastSuccess"]')
  const frames = new Set<string>()
  for (let i = 0; i < 6; i++) {
    frames.add(await icon.innerHTML())
    await page.waitForTimeout(120)
  }
  assert.ok(frames.size > 1, 'the toast icon still animates')
})

test('a Kanban card keeps one cursor, the arrow, everywhere but its drag handle', async (t) => {
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } })
  t.after(() => page.close())
  await page.goto(origin + '/#VB')
  const card = page.locator('[data-task="VB-3"]')
  await card.waitFor()
  const box = (await card.boundingBox())!
  const cursors = new Set<string>()
  for (let y = box.y + 1; y < box.y + box.height - 1; y += 5)
    for (let x = box.x + 1; x < box.x + box.width - 1; x += 9)
      cursors.add(
        await page.evaluate(
          ({ x, y }) => {
            const el = document.elementFromPoint(x, y)!
            if (el.closest('[data-task-handle]')) return 'handle'
            const cursor = getComputedStyle(el).cursor
            return cursor === 'auto' ? 'default' : cursor
          },
          { x, y },
        ),
      )
  cursors.delete('handle')
  assert.deepEqual([...cursors], ['default'])
})

test('switching project scopes lets review and done cards settle without reversing', async (t) => {
  for (const id of ['SCOPE', 'OTHER']) {
    await app.inject({ method: 'POST', url: '/api/projects', payload: { id, name: id } })
    t.after(() => app.inject({ method: 'DELETE', url: '/api/projects/' + id }))
    for (const status of ['review', 'done']) {
      for (let i = 0; i < (id === 'SCOPE' ? 1 : 18); i++) {
        await app.inject({
          method: 'POST',
          url: '/api/projects/' + id + '/tasks',
          headers: { 'x-actor': 'me' },
          payload: { title: status + i, status },
        })
      }
    }
  }
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } })
  t.after(() => page.close())
  await page.goto(origin + '/#all')
  await page.locator('[data-card-slot="SCOPE-1"]').waitFor()
  for (const scope of ['SCOPE', 'all']) {
    await page.evaluate((next) => {
      location.hash = next
    }, scope)
    // Sample the actual compositor timing at fixed intervals, including the last frame.
    const traces = await page.waitForFunction(() => {
      const slots = [...document.querySelectorAll<HTMLElement>('[data-card-slot^="SCOPE-"]')]
      if (slots.length !== 2 || slots.some((slot) => !slot.getAnimations().length)) return false
      return slots.map((slot) => {
        const animation = slot.getAnimations()[0]!
        const duration = Number(animation.effect!.getTiming().duration)
        animation.pause()
        const positions = Array.from({ length: 101 }, (_, i) => {
          animation.currentTime = (duration * i) / 100
          return slot.getBoundingClientRect().top
        })
        animation.finish()
        return { positions, duration }
      })
    })
    const samples = await traces.jsonValue()
    assert.ok(samples)
    for (const { positions, duration } of samples) {
      const direction = Math.sign(positions.at(-1)! - positions[0]!)
      assert.ok(duration >= 400 && duration <= 500)
      assert.ok(Math.abs(positions[0]! - positions.at(-1)! - 24) < 1)
      assert.ok(
        positions.every((y, i) => !i || direction * (y - positions[i - 1]!) >= -0.1),
        'card reversed before settling',
      )
    }
  }
})

test('a card pushed again while it is still gliding carries on from where it is, without snapping back', async (t) => {
  const me = { 'x-actor': 'me' }
  const agent = { 'x-actor': 'codex' }
  await app.inject({ method: 'POST', url: '/api/projects', payload: { id: 'PUSH', name: 'Trượt tiếp' }, headers: me })
  t.after(() => app.inject({ method: 'DELETE', url: '/api/projects/PUSH' }))
  for (const title of ['Một', 'Hai', 'Ba'])
    await app.inject({
      method: 'POST',
      url: '/api/projects/PUSH/tasks',
      payload: { title, status: 'in_progress' },
      headers: me,
    })
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } })
  t.after(() => page.close())
  // A slow machine makes the second change land mid-glide, as it does on a busy laptop.
  await (await page.context().newCDPSession(page)).send('Emulation.setCPUThrottlingRate', { rate: 4 })
  await page.goto(origin + '/#PUSH')
  await page.locator('[data-task="PUSH-3"]').waitFor()
  await page.evaluate(() => {
    const trace: number[] = ((window as unknown as { trace: number[] }).trace = [])
    const start = performance.now()
    const tick = () => {
      const card = document.querySelector('[data-task="PUSH-1"]')
      if (card) trace.push(card.getBoundingClientRect().top)
      if (performance.now() - start < 4000) requestAnimationFrame(tick)
    }
    requestAnimationFrame(tick)
  })
  // Two Agent tasks land on top of the lane one after the other, each pushing PUSH-1 down while it glides.
  const refresh = () => page.evaluate(() => window.dispatchEvent(new Event('focus')))
  await app.inject({
    method: 'POST',
    url: '/api/projects/PUSH/tasks',
    payload: { title: 'Bốn', status: 'in_progress' },
    headers: agent,
  })
  await refresh()
  await page.locator('[data-task="PUSH-4"]').waitFor()
  await page.waitForTimeout(60)
  await app.inject({
    method: 'POST',
    url: '/api/projects/PUSH/tasks',
    payload: { title: 'Năm', status: 'in_progress' },
    headers: agent,
  })
  await refresh()
  await page.locator('[data-task="PUSH-5"]').waitFor()
  await page.waitForTimeout(1500)
  const trace = await page.evaluate(() => (window as unknown as { trace: number[] }).trace)
  const end = trace.at(-1)!
  // It only ever moves down towards its final place: no frame takes it back up.
  for (let i = 1; i < trace.length; i++)
    assert.ok(trace[i]! >= trace[i - 1]! - 1, `PUSH-1 jumped back up ${(trace[i - 1]! - trace[i]!).toFixed(0)}px`)
  assert.ok(Math.abs(trace.at(-2)! - end) < 1, 'it settles')
})

test('a Kanban lane header keeps its height whether the lane is empty or not', async (t) => {
  const me = { 'x-actor': 'me' }
  await app.inject({ method: 'POST', url: '/api/projects', payload: { id: 'HEAD', name: 'Tiêu đề cột' }, headers: me })
  t.after(() => app.inject({ method: 'DELETE', url: '/api/projects/HEAD' }))
  await app.inject({ method: 'POST', url: '/api/projects/HEAD/tasks', payload: { title: 'Một' }, headers: me })
  const page = await browser.newPage({ viewport: { width: 1440, height: 800 } })
  t.after(() => page.close())
  await page.goto(origin + '/#HEAD')
  await page.locator('[data-task="HEAD-1"]').waitFor()
  const heights = () =>
    page.evaluate(() =>
      [...document.querySelectorAll('[data-lane]')].map(
        (lane) => lane.firstElementChild!.getBoundingClientRect().height,
      ),
    )
  // "Cần làm" has a card and its add button; the other three are empty.
  assert.equal(new Set(await heights()).size, 1)
  const before = await page
    .locator('[data-lane="todo"]')
    .evaluate((lane) => lane.firstElementChild!.getBoundingClientRect().height)
  // Emptying the lane leaves its header as tall as before.
  await app.inject({ method: 'PATCH', url: '/api/tasks/HEAD-1', payload: { status: 'done' }, headers: me })
  await page.evaluate(() => window.dispatchEvent(new Event('focus')))
  await page.locator('[data-lane="done"] [data-task="HEAD-1"]').waitFor()
  assert.equal(
    await page.locator('[data-lane="todo"]').evaluate((lane) => lane.firstElementChild!.getBoundingClientRect().height),
    before,
  )
  assert.equal(new Set(await heights()).size, 1)
})

test('sidebar rows change colour at once on hover and keep it, with no fading highlight in between', async (t) => {
  await app.inject({
    method: 'POST',
    url: '/api/projects',
    payload: { id: 'SIDE', name: 'Chore', color: 'teal' },
    headers: { 'x-actor': 'me' },
  })
  t.after(() => app.inject({ method: 'DELETE', url: '/api/projects/SIDE' }))
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 }, colorScheme: 'dark' })
  t.after(() => page.close())
  await page.goto(origin + '/#VB')
  await page.locator('[data-task="VB-1"]').waitFor()
  const sidebar = page.locator('[data-slot="sidebar"]')
  // What the screen shows at one point of a row.
  const painted = async (name: string) => {
    const box = (await page.getByRole('link', { name }).first().boundingBox())!
    return (
      await page.screenshot({ clip: { x: box.x + box.width - 20, y: box.y + box.height / 2, width: 1, height: 1 } })
    ).toString('base64')
  }
  await page.mouse.move(700, 400)
  await page.waitForTimeout(300)
  const selected = await painted('Dự án mẫu')
  const plain = await painted('Chore')
  // Onto a plain row, then straight across to the selected one and back: every frame shows the final colour.
  const chore = (await page.getByRole('link', { name: 'Chore' }).first().boundingBox())!
  await page.mouse.move(chore.x + 30, chore.y + chore.height / 2)
  const hovered = await painted('Chore')
  assert.notEqual(hovered, plain, 'the hovered row lights up')
  for (let i = 0; i < 5; i++) {
    assert.equal(await painted('Chore'), hovered, `frame ${i}: the hovered row changed colour`)
    assert.equal(await painted('Dự án mẫu'), selected, `frame ${i}: the selected row changed colour`)
  }
  assert.equal(await sidebar.locator('[data-slot="trigger-highlight"]').count(), 0, 'no animated highlight')
  await page.mouse.move(700, 400)
  assert.equal(await painted('Chore'), plain)
})

test('the drag handle stays hidden from the mouse, and the keyboard reaches it to move a card to the next lane', async (t) => {
  await app.inject({
    method: 'POST',
    url: '/api/projects',
    payload: { id: 'KEYS', name: 'Bàn phím' },
    headers: { 'x-actor': 'me' },
  })
  t.after(() => app.inject({ method: 'DELETE', url: '/api/projects/KEYS' }))
  await app.inject({
    method: 'POST',
    url: '/api/projects/KEYS/tasks',
    payload: { title: 'Bằng phím' },
    headers: { 'x-actor': 'me' },
  })
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } })
  t.after(() => page.close())
  await page.goto(origin + '/#KEYS')
  const card = page.locator('[data-task="KEYS-1"]')
  const handle = card.getByRole('button', { name: 'Di chuyển KEYS-1' })
  // A mouse over the card does not bring the handle up, and it takes no room.
  await card.hover()
  const hidden = (await handle.boundingBox())!
  assert.ok(hidden.width <= 1 && hidden.height <= 1, 'the handle is out of sight for the mouse')

  // Tab from the title lands on it, and then it shows.
  await card.locator('.task-title').focus()
  await page.keyboard.press('Tab')
  assert.equal(await handle.evaluate((el) => el === document.activeElement), true)
  const shown = (await handle.boundingBox())!
  assert.ok(shown.width >= 20 && shown.height >= 20, 'the focused handle is visible')

  // Space picks the card up, arrows carry it over the next lane, Space drops it there.
  await page.keyboard.press('Space')
  await page.locator('[data-dnd-dragging]').waitFor()
  for (let i = 0; i < 40 && !(await page.locator('[data-lane="in_progress"][data-over="true"]').count()); i++)
    await page.keyboard.press('Shift+ArrowRight')
  await page.locator('[data-lane="in_progress"][data-over="true"]').waitFor()
  await page.keyboard.press('Space')
  await page.locator('[data-lane="in_progress"] [data-task="KEYS-1"]').waitFor()
  await page.waitForFunction(async () => (await (await fetch('/api/tasks/KEYS-1')).json()).status === 'in_progress')
})

test('a question from an Agent shows on its card and is answered in the review inbox', async (t) => {
  const agent = { 'x-actor': 'codex' }
  await app.inject({ method: 'POST', url: '/api/projects', payload: { id: 'QST', name: 'Hỏi đáp' } })
  t.after(() => app.inject({ method: 'DELETE', url: '/api/projects/QST' }))
  const task = { title: 'Đổi màu nút', status: 'in_progress', assignee: 'agent' }
  await app.inject({ method: 'POST', url: '/api/projects/QST/tasks', payload: task, headers: agent })
  const ask = { body: 'Nút nên màu **xanh** hay đỏ?', question: true }
  await app.inject({ method: 'POST', url: '/api/tasks/QST-1/comments', payload: ask, headers: agent })
  const page = await browser.newPage({ viewport: { width: 320, height: 800 }, reducedMotion: 'reduce' })
  t.after(() => page.close())
  await page.goto(origin + '/#QST')
  const tag = page.locator('[data-task="QST-1"]').getByText('Cần bạn trả lời')
  await tag.waitFor()

  await page.goto(origin + '/#review')
  const item = page.getByRole('article', { name: 'Đổi màu nút' })
  await item.getByText('xanh', { exact: true }).waitFor()
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true)
  await item.getByRole('button', { name: 'Gửi trả lời' }).click()
  await item.getByText('Nhập câu trả lời.').waitFor()
  await item.getByRole('textbox', { name: 'Trả lời' }).fill('Màu xanh')
  await item.getByRole('button', { name: 'Gửi trả lời' }).click()
  await item.waitFor({ state: 'detached' })
  const events = (await app.inject('/api/tasks/QST-1/events')).json()
  assert.deepEqual([events.at(-1).actor, events.at(-1).body], ['me', 'Màu xanh'])
  await page.goto(origin + '/#QST')
  await page.locator('[data-task="QST-1"]').waitFor()
  await tag.waitFor({ state: 'detached' })
})

test('images pasted, dropped or chosen go into a task and its comments and show up in the detail', async (t) => {
  await app.inject({ method: 'POST', url: '/api/projects', payload: { id: 'PIC', name: 'Ảnh' } })
  t.after(() => app.inject({ method: 'DELETE', url: '/api/projects/PIC' }))
  await app.inject({ method: 'POST', url: '/api/projects/PIC/tasks', payload: { title: 'Có sẵn' } })
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 }, reducedMotion: 'reduce' })
  t.after(() => page.close())
  await page.goto(origin + '/#PIC')
  // Sends a real PNG into a field the way the browser would.
  const give = (field: Locator, how: 'paste' | 'drop', name: string) =>
    field.evaluate(
      async (element, { kind, fileName }) => {
        const canvas = document.createElement('canvas')
        canvas.width = 40
        canvas.height = 20
        canvas.getContext('2d')!.fillRect(0, 0, 40, 20)
        const blob = await new Promise<Blob>((done) => canvas.toBlob((b) => done(b!)))
        const data = new DataTransfer()
        data.items.add(new File([blob], fileName, { type: 'image/png' }))
        const init = { bubbles: true, cancelable: true }
        element.dispatchEvent(
          kind === 'paste'
            ? new ClipboardEvent('paste', { ...init, clipboardData: data })
            : new DragEvent('drop', { ...init, dataTransfer: data }),
        )
      },
      { kind: how, fileName: name },
    )
  await page.getByRole('button', { name: 'Thêm công việc' }).click()
  const form = page.getByRole('dialog', { name: 'Thêm công việc' })
  await form.getByLabel('Tiêu đề').fill('Nút bị lệch')
  const description = form.getByRole('textbox', { name: 'Mô tả' })
  await description.fill('Xem ảnh:')
  await give(description, 'paste', 'a.png')
  await form.getByRole('group', { name: 'Ảnh trong Mô tả' }).locator('img').waitFor()
  // The box keeps to what was written; the picture is under it.
  assert.equal(await description.inputValue(), 'Xem ảnh:')
  await give(description, 'drop', 'b.png')
  await page.waitForFunction(() => document.querySelectorAll('[aria-label="Ảnh trong Mô tả"] img').length === 2)
  // Spaces and new lines at the end can still be typed, and a picture taken out again.
  await description.focus()
  await page.keyboard.press('End')
  await page.keyboard.type(' dòng một')
  await page.keyboard.press('Enter')
  await page.keyboard.press('Enter')
  await page.keyboard.type('dòng hai ')
  assert.equal(await description.inputValue(), 'Xem ảnh: dòng một\n\ndòng hai ')
  await give(description, 'paste', 'thua.png')
  await form.getByRole('button', { name: 'Bỏ ảnh thua.png' }).click()
  await form.getByRole('button', { name: 'Bỏ ảnh thua.png' }).waitFor({ state: 'detached' })
  await form.getByRole('button', { name: 'Tạo công việc' }).click()
  await form.waitFor({ state: 'hidden' })
  assert.match(
    (await app.inject('/api/tasks/PIC-2')).json().description,
    /^Xem ảnh: dòng một\n\ndòng hai \n\n!\[a\.png\]\(\/api\/attachments\/[\w-]+\) !\[b\.png\]\(\/api\/attachments\/[\w-]+\)$/,
  )

  await page.getByRole('button', { name: 'Nút bị lệch' }).click()
  const detail = page.getByRole('dialog', { name: 'Nút bị lệch' })
  const loaded = (count: number) =>
    page.waitForFunction(
      (wanted) =>
        [...document.querySelectorAll<HTMLImageElement>('img:is(.rich-image *)')].filter((i) => i.naturalWidth === 40)
          .length === wanted,
      count,
    )
  await loaded(2)
  // One size for all, whatever the picture's own; a click shows it large, and Escape only closes that.
  const thumb = detail.getByRole('button', { name: 'Xem ảnh a.png' })
  const size = (await thumb.boundingBox())!
  assert.deepEqual([Math.round(size.width), Math.round(size.height)], [144, 96])
  await thumb.click()
  const large = page.getByRole('dialog', { name: 'a.png' })
  await large.getByRole('img').waitFor()
  await page.keyboard.press('Escape')
  await large.waitFor({ state: 'hidden' })
  assert.equal(await detail.isVisible(), true)
  await thumb.click()
  await large.getByRole('img').waitFor()
  await page.mouse.click(8, 8)
  await large.waitFor({ state: 'hidden' })
  assert.equal(await detail.isVisible(), true)
  const comment = detail.getByRole('textbox', { name: 'Bình luận' })
  await give(comment, 'paste', 'c.png')
  await detail.getByRole('group', { name: 'Ảnh trong Bình luận' }).locator('img').waitFor()
  await detail.getByRole('button', { name: 'Gửi bình luận' }).click()
  await loaded(3)
  // Pasting text that brings a picture of itself along stays a paste of text.
  await comment.evaluate((element) => {
    const data = new DataTransfer()
    data.setData('text/plain', 'chữ')
    data.items.add(new File(['x'], 'x.png', { type: 'image/png' }))
    element.dispatchEvent(new ClipboardEvent('paste', { bubbles: true, cancelable: true, clipboardData: data }))
  })
  await page.waitForTimeout(200)
  assert.equal(await comment.inputValue(), '')
})

test('the storage panel shows what takes up space and clears finished tasks after asking', async (t) => {
  await app.inject({ method: 'POST', url: '/api/projects', payload: { id: 'STO', name: 'Kho' } })
  t.after(() => app.inject({ method: 'DELETE', url: '/api/projects/STO' }))
  for (const [title, status] of [
    ['Xong rồi', 'done'],
    ['Chưa xong', 'todo'],
  ])
    await app.inject({
      method: 'POST',
      url: '/api/projects/STO/tasks',
      payload: { title, status },
      headers: { 'x-actor': 'me' },
    })
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 }, reducedMotion: 'reduce' })
  t.after(() => page.close())
  await page.goto(origin + '/#STO')
  await page.locator('[data-task="STO-1"]').waitFor()
  await page.getByRole('button', { name: 'Dung lượng' }).click()
  const panel = page.getByRole('dialog', { name: 'Dung lượng' })
  await panel.getByText('1/2 đã xong').waitFor()
  assert.deepEqual(await findClippedControls(page, '[role=dialog]'), [])
  const pick = async (label: string, option: string) => {
    await panel.getByRole('combobox', { name: label, exact: true }).click()
    await page.getByRole('option', { name: option, exact: true }).click()
  }
  await pick('Trong', 'Kho')
  await panel.getByText('Không có công việc nào để dọn.').waitFor()
  const clean = panel.getByRole('button', { name: 'Xóa công việc đã xong' })
  assert.equal(await clean.isDisabled(), true)
  await pick('Công việc', 'Mọi công việc đã xong')
  await panel.getByText(/^1 công việc, khoảng/).waitFor()
  await clean.click()
  const confirm = page.getByRole('alertdialog')
  await confirm.getByRole('button', { name: 'Giữ lại' }).click()
  assert.equal((await app.inject('/api/tasks/STO-1')).statusCode, 200)
  await clean.click()
  await confirm.getByRole('button', { name: 'Xác nhận xóa' }).click()
  await panel.getByText('0/1 đã xong').waitFor()
  assert.equal((await app.inject('/api/tasks/STO-1')).statusCode, 404)
  assert.equal((await app.inject('/api/tasks/STO-2')).statusCode, 200)

  // Deleting on its own is off until it is confirmed.
  await pick('Xóa công việc đã xong', 'Sau 365 ngày')
  await panel.getByText('Chưa có công việc nào xong hơn 365 ngày').waitFor()
  assert.equal((await app.inject('/api/storage')).json().retentionDays, null)
  await panel.getByRole('button', { name: 'Bật tự động xóa' }).click()
  await panel.getByRole('button', { name: 'Bật tự động xóa' }).waitFor({ state: 'detached' })
  assert.equal((await app.inject('/api/storage')).json().retentionDays, 365)
  await pick('Xóa công việc đã xong', 'Giữ mãi')
  await page.waitForFunction(async () => (await (await fetch('/api/storage')).json()).retentionDays === null)
})

test('the header shows open questions, answered with one click or with a note', async (t) => {
  await app.inject({ method: 'POST', url: '/api/projects', payload: { id: 'HDR', name: 'Header' } })
  t.after(() => app.inject({ method: 'DELETE', url: '/api/projects/HDR' }))
  const headers = { 'x-actor': 'claude' }
  const payload = { title: 'Nút xóa', status: 'in_progress', assignee: 'agent' }
  await app.inject({ method: 'POST', url: '/api/projects/HDR/tasks', payload, headers })
  const ask = (body: string, options: string[]) =>
    app.inject({
      method: 'POST',
      url: '/api/tasks/HDR-1/comments',
      payload: { body, question: true, options },
      headers,
    })
  const answers = async () =>
    (await app.inject('/api/tasks/HDR-1/events'))
      .json()
      .filter((e: { actor: string }) => e.actor === 'me')
      .map((e: { body: string }) => e.body)
  const page = await browser.newPage({ viewport: { width: 320, height: 800 }, reducedMotion: 'reduce' })
  t.after(() => page.close())
  await page.goto(origin + '/#HDR')
  await page.locator('[data-task="HDR-1"]').waitFor()
  const bell = page.locator('header').getByRole('button', { name: /câu hỏi cần bạn trả lời/ })
  assert.equal(await bell.count(), 0)
  for (const body of ['Màu nào?', 'Cỡ nào?', 'Bo góc?']) await ask(body, ['Phương án A', 'Phương án B'])
  await page.evaluate(() => window.dispatchEvent(new Event('focus')))
  await page.locator('header').getByRole('button', { name: '3 câu hỏi cần bạn trả lời' }).waitFor()
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true)

  // One click on an offered answer is all it takes, and only closes its own question.
  await bell.click()
  const list = page.getByRole('dialog', { name: 'Agent đang chờ bạn trả lời' })
  const item = (body: string) => list.getByRole('listitem').filter({ hasText: body })
  // Whether the Agent stands by tells the owner if it has to be told to go on.
  await item('Màu nào?').getByText('claude không đứng chờ.').waitFor()
  await app.inject({ method: 'POST', url: '/api/tasks/HDR-1/wait', headers })
  await page.evaluate(() => window.dispatchEvent(new Event('focus')))
  await item('Màu nào?').getByText('claude đang chờ và sẽ làm tiếp').waitFor()
  await item('Màu nào?').getByRole('button', { name: 'Phương án B' }).click()
  await item('Màu nào?').waitFor({ state: 'detached' })
  assert.deepEqual(await answers(), ['Phương án B'])

  // Writing: an offered answer is only picked, and goes along with the note. A draft outlives closing the list.
  await item('Cỡ nào?').getByRole('button', { name: 'Nhập thêm hoặc trả lời khác' }).click()
  await item('Cỡ nào?').getByRole('button', { name: 'Gửi trả lời' }).click()
  await item('Cỡ nào?').getByText('Chọn một phương án hoặc nhập câu trả lời.').waitFor()
  await item('Cỡ nào?').getByRole('button', { name: 'Phương án A' }).click()
  await item('Cỡ nào?').getByRole('textbox').fill('nhưng nhỏ hơn')
  await page.keyboard.press('Escape')
  await list.waitFor({ state: 'hidden' })
  await bell.click()
  assert.equal(await item('Cỡ nào?').getByRole('textbox').inputValue(), 'nhưng nhỏ hơn')
  await item('Cỡ nào?').getByRole('button', { name: 'Gửi trả lời' }).click()
  await item('Cỡ nào?').waitFor({ state: 'detached' })
  assert.deepEqual(await answers(), ['Phương án B', 'Phương án A\n\nnhưng nhỏ hơn'])

  // The task itself offers the same, and the icon goes with the last question.
  await item('Bo góc?').getByRole('button', { name: 'Nút xóa' }).click()
  const detail = page.getByRole('dialog', { name: 'Nút xóa' })
  await detail.getByRole('region', { name: 'Câu hỏi của claude' }).getByRole('button', { name: 'Phương án A' }).click()
  await detail.getByRole('region', { name: 'Câu hỏi của claude' }).waitFor({ state: 'detached' })
  await bell.waitFor({ state: 'detached' })
  assert.equal((await answers()).length, 3)
})

test('delete buttons read as red, with enough contrast, on both themes', async (t) => {
  for (const colorScheme of ['light', 'dark'] as const) {
    const page = await browser.newPage({ viewport: { width: 1280, height: 800 }, colorScheme, reducedMotion: 'reduce' })
    t.after(() => page.close())
    await page.goto(origin + '/#VB')
    await page.getByRole('button', { name: 'Thêm công việc' }).click()
    await page.getByRole('dialog').getByLabel('Tiêu đề').fill('Nháp')
    await page.keyboard.press('Escape')
    const discard = page.getByRole('button', { name: 'Bỏ thay đổi' })
    await discard.waitFor()
    const read = () =>
      discard.evaluate((button) => {
        const canvas = document.createElement('canvas').getContext('2d', { willReadFrequently: true })!
        // Colours painted over each other, outermost first, as the screen shows them.
        const paint = (...colors: string[]) => {
          for (const color of colors) {
            canvas.fillStyle = color
            canvas.fillRect(0, 0, 1, 1)
          }
          return [...canvas.getImageData(0, 0, 1, 1).data].slice(0, 3)
        }
        const behind: string[] = []
        for (let el: Element | null = button; el; el = el.parentElement)
          behind.unshift(getComputedStyle(el).backgroundColor)
        return { text: paint(...behind, getComputedStyle(button).color), back: paint(...behind) }
      })
    const luminance = (rgb: number[]) => {
      const [r, g, b] = rgb.map((v) => (v / 255 <= 0.04045 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4))
      return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!
    }
    for (const hovered of [false, true]) {
      if (hovered) {
        await discard.hover()
        await page.waitForTimeout(300)
      }
      const { text, back } = await read()
      const [light, dark] = [luminance(text), luminance(back)].toSorted((a, b) => b - a)
      const ratio = (light! + 0.05) / (dark! + 0.05)
      const where = `${colorScheme}${hovered ? ', hovered' : ''}: text ${text}, on ${back}, ${ratio.toFixed(2)}:1`
      assert.ok(text[0]! > text[1]! * 1.5 && text[0]! > text[2]! * 1.5, where)
      assert.ok(ratio >= (colorScheme === 'dark' ? 4.5 : 3), where)
    }
  }
})

test('steps show as progress on the card and in full in the detail, following the Agent live', async (t) => {
  await app.inject({ method: 'POST', url: '/api/projects', payload: { id: 'STEP', name: 'Các bước' } })
  t.after(() => app.inject({ method: 'DELETE', url: '/api/projects/STEP' }))
  const headers = { 'x-actor': 'claude' }
  const payload = { title: 'Việc nhiều bước', status: 'in_progress', assignee: 'agent' }
  await app.inject({ method: 'POST', url: '/api/projects/STEP/tasks', payload, headers })
  const set = (done: number) =>
    app.inject({
      method: 'PUT',
      url: '/api/tasks/STEP-1/steps',
      payload: { steps: [1, 2, 3, 4, 5].map((n) => ({ title: 'Bước số ' + n, done: n <= done })) },
      headers,
    })
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 }, reducedMotion: 'reduce' })
  t.after(() => page.close())
  await page.goto(origin + '/#STEP')
  const card = page.locator('[data-task="STEP-1"]')
  await card.waitFor()
  assert.equal(await card.locator('[data-steps]').count(), 0)
  const sync = () => page.evaluate(() => window.dispatchEvent(new Event('focus')))
  await set(3)
  await sync()
  await card.getByText('3/5').waitFor()
  assert.equal(await card.locator('[data-steps]').getAttribute('title'), 'Đang làm: Bước số 4')

  // Open in the drawer, they move on without the task counting as changed elsewhere.
  await card.locator('.task-title').click()
  const list = page.getByRole('region', { name: 'Các bước' })
  await list.getByText('3/5').waitFor()
  assert.match(await list.locator('[aria-current="step"]').innerText(), /Bước số 4/)
  await set(4)
  await sync()
  await list.getByText('4/5').waitFor()
  assert.match(await list.locator('[aria-current="step"]').innerText(), /Bước số 5/)
  assert.equal(await page.getByRole('button', { name: 'Chỉnh sửa' }).isEnabled(), true)
})

test('an image in a question opens large without closing the list of questions', async (t) => {
  await app.inject({ method: 'POST', url: '/api/projects', payload: { id: 'QIMG', name: 'Ảnh hỏi' } })
  t.after(() => app.inject({ method: 'DELETE', url: '/api/projects/QIMG' }))
  const headers = { 'x-actor': 'claude' }
  const payload = { title: 'Chọn mẫu', status: 'in_progress', assignee: 'agent' }
  await app.inject({ method: 'POST', url: '/api/projects/QIMG/tasks', payload, headers })
  const png = Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
    'base64',
  )
  const image = (
    await app.inject({
      method: 'POST',
      url: '/api/attachments?name=mau.png',
      payload: png,
      headers: { 'content-type': 'image/png' },
    })
  ).json()
  const body = `Mẫu nào?\n\n![mau.png](/api/attachments/${image.id})`
  await app.inject({
    method: 'POST',
    url: '/api/tasks/QIMG-1/comments',
    payload: { body, question: true, options: ['Một', 'Hai'] },
    headers,
  })
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 }, reducedMotion: 'reduce' })
  t.after(() => page.close())
  await page.goto(origin + '/#QIMG')
  await page
    .locator('header')
    .getByRole('button', { name: /câu hỏi cần bạn trả lời/ })
    .click()
  const list = page.getByRole('dialog', { name: 'Agent đang chờ bạn trả lời' })
  await list.getByRole('button', { name: 'Xem ảnh mau.png' }).click()
  const large = page.getByRole('dialog', { name: 'mau.png' })
  await large.waitFor()
  await large.getByRole('img').click()
  assert.equal(await large.isVisible(), true)
  assert.equal(await large.getByRole('link').count(), 0)
  await page.mouse.click(8, 8)
  await large.waitFor({ state: 'hidden' })
  await list.getByRole('button', { name: 'Xem ảnh mau.png' }).click()
  await large.getByRole('button', { name: 'Đóng' }).click()
  await large.waitFor({ state: 'hidden' })
  await list.getByRole('button', { name: 'Hai' }).click()
  await list.waitFor({ state: 'hidden' })
  assert.equal((await app.inject('/api/tasks/QIMG-1/events')).json().at(-1).body, 'Hai')
})

test('the system panel shows how the board runs, and a page left open offers to load a newer version', async (t) => {
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 }, reducedMotion: 'reduce' })
  t.after(() => page.close())
  await page.goto(origin + '/#VB')
  // The links at the foot of the sidebar, the most used first.
  const foot = page.locator('[data-slot="sidebar-footer"]')
  await foot.waitFor()
  assert.deepEqual(await foot.locator('[data-slot="sidebar-menu-button"]').allInnerTexts(), [
    'Hệ thống',
    'Dung lượng',
    'Hướng dẫn Agent',
    'Tài liệu API',
  ])
  await foot.getByRole('button', { name: 'Hệ thống' }).click()
  const panel = page.getByRole('dialog', { name: 'Hệ thống' })
  await panel.waitFor()
  // It opens over the work rather than in place of it.
  assert.equal(await page.evaluate(() => location.hash), '#VB')
  assert.deepEqual(await findClippedControls(page, '[role=dialog]'), [])
  await page.getByRole('figure', { name: 'Bộ nhớ (RAM)' }).waitFor()
  await page.getByText('pnpm board install').waitFor()
  // Run by hand there is nothing to restart it.
  assert.equal(await page.getByRole('button', { name: 'Khởi động lại' }).count(), 0)
  await page
    .getByRole('log')
    .getByText(/VibeBoard v.* đã chạy ở/)
    .waitFor()
  // Chromium paints its native track if scrollbar-width: thin overrides the custom thumb.
  const logs = panel.getByRole('region', { name: 'Logs hoạt động' })
  assert.deepEqual(
    await logs.evaluate((el) => [
      getComputedStyle(el).scrollbarWidth,
      getComputedStyle(el, '::-webkit-scrollbar-track').backgroundColor,
    ]),
    ['auto', 'rgba(0, 0, 0, 0)'],
  )
  await page.getByRole('button', { name: 'Chỉ lỗi và cảnh báo' }).click()
  await page.getByRole('log').getByText('Không có lỗi nào.').waitFor()

  // As a service, with an update that failed; at 320px nothing sticks out.
  await page.setViewportSize({ width: 320, height: 800 })
  const at = new Date().toISOString()
  const commit = 'abcdef0123'
  const posted: string[] = []
  await page.route('**/api/system', async (route) => {
    const real = await (await route.fetch({ method: 'GET', postData: undefined })).json()
    const last = { state: 'failed', commit, subject: 'Sửa', startedAt: at, finishedAt: at, error: 'x'.repeat(200) }
    const latest = { commit, subject: 'Sửa', version: '99.0.0' }
    await route.fulfill({ json: { ...real, service: true, update: { auto: true, behind: true, latest, last } } })
  })
  await page.route('**/api/system/*', (route) => {
    if (route.request().method() !== 'POST') return route.continue()
    posted.push(new URL(route.request().url()).pathname)
    return route.fulfill({ status: 202, json: { ok: true } })
  })
  await page.route('**/api/workspace', async (route) => {
    const response = await route.fetch()
    await route.fulfill({ response, json: { ...(await response.json()), version: '99.0.0' } })
  })
  await page.reload()
  await page.getByRole('button', { name: 'Bật/tắt thanh bên' }).click()
  await page.getByRole('button', { name: 'Hệ thống' }).click()
  await page.getByText('Bản mới bị lỗi nên bảng vẫn chạy bản cũ.').waitFor()
  assert.equal(await panel.evaluate((el) => el.scrollWidth <= el.clientWidth && el.clientWidth <= innerWidth), true)
  await page.getByRole('button', { name: 'Thử lại' }).click()
  await page.getByRole('button', { name: 'Khởi động lại' }).click()
  await page.waitForTimeout(300)
  assert.deepEqual(posted, ['/api/system/update', '/api/system/restart'])
})

test('the owner writes a project context and keeps or drops what Agents suggest', async (t) => {
  await app.inject({ method: 'POST', url: '/api/projects', payload: { id: 'BC', name: 'Có bối cảnh' } })
  t.after(() => app.inject({ method: 'DELETE', url: '/api/projects/BC' }))
  const page = await browser.newPage({ viewport: { width: 320, height: 800 }, reducedMotion: 'reduce' })
  t.after(() => page.close())
  await page.goto(origin + '/#BC')
  await page.getByRole('tab', { name: /^Tài liệu/ }).click()
  await page.getByRole('button', { name: 'Bối cảnh dự án' }).click()
  const panel = page.getByRole('dialog', { name: 'Bối cảnh dự án', exact: true })
  await panel.getByRole('button', { name: 'Viết bối cảnh' }).click()
  const box = panel.getByRole('textbox', { name: 'Nội dung' })
  assert.match(await box.inputValue(), /## Mục tiêu/)
  await box.fill('## Mục tiêu\n\nBán **hàng**')
  // Leaving with unsaved text asks first.
  await page.keyboard.press('Escape')
  await page.getByRole('button', { name: 'Tiếp tục sửa' }).click()
  await panel.getByRole('button', { name: 'Lưu bối cảnh' }).click()
  await panel.locator('strong').getByText('hàng').waitFor()
  assert.equal((await app.inject('/api/projects/BC')).json().context, '## Mục tiêu\n\nBán **hàng**')

  for (const body of ['Giữ lại', 'Bỏ đi'])
    await app.inject({
      method: 'POST',
      url: '/api/projects/BC/context-notes',
      payload: { body },
      headers: { 'x-actor': 'codex' },
    })
  await page.evaluate(() => window.dispatchEvent(new Event('focus')))
  const suggestions = panel.getByRole('region', { name: 'Đề xuất từ Agent' }).getByRole('listitem')
  await suggestions.nth(1).waitFor()
  // Seen from the outside as well: on the tab and on the pinned row.
  assert.match((await page.locator('[role=tab]').last().textContent())!, /có nội dung mới/)
  await page.getByText('2 đề xuất').waitFor()
  assert.equal(await panel.evaluate((el) => el.scrollWidth <= el.clientWidth), true)
  await suggestions.filter({ hasText: 'Giữ lại' }).getByRole('button', { name: 'Lưu vào bối cảnh' }).click()
  await panel.getByRole('region', { name: 'Nội dung bối cảnh' }).getByText('Giữ lại').waitFor()
  await suggestions.filter({ hasText: 'Bỏ đi' }).getByRole('button', { name: 'Bỏ', exact: true }).click()
  await panel.getByRole('region', { name: 'Đề xuất từ Agent' }).waitFor({ state: 'detached' })
  assert.equal(
    (await app.inject('/api/projects/BC')).json().context,
    '## Mục tiêu\n\nBán **hàng**\n\n## Ghi nhớ\n\n- Giữ lại',
  )
})

test('documents have their own tab: found by name, read, downloaded, and reached from the task', async (t) => {
  await app.inject({ method: 'POST', url: '/api/projects', payload: { id: 'TL', name: 'Có tài liệu' } })
  t.after(() => app.inject({ method: 'DELETE', url: '/api/projects/TL' }))
  const headers = { 'x-actor': 'codex' }
  const task = { title: 'Viết báo cáo', status: 'review', assignee: 'agent', result: 'Đã viết.' }
  await app.inject({ method: 'POST', url: '/api/projects/TL/tasks', payload: task, headers })
  const save = (title: string, body: string, taskId?: string) =>
    app.inject({ method: 'PUT', url: '/api/projects/TL/documents', payload: { title, body, taskId }, headers })
  const page = await browser.newPage({ viewport: { width: 320, height: 800 }, reducedMotion: 'reduce' })
  t.after(() => page.close())
  await page.goto(origin + '/#TL')
  await page.getByRole('tab', { name: /^Tài liệu/ }).click()
  await page.getByText('Chưa có tài liệu').waitFor()
  await save('Kế hoạch năm', 'Kế hoạch')
  await save(
    'Báo cáo/quý',
    '# Tổng quan\n\nDoanh thu **tăng**.\n\n## Chi tiết\n\n| A | B |\n|---|---|\n| 1 | 2 |',
    'TL-1',
  )
  await page.evaluate(() => window.dispatchEvent(new Event('focus')))
  const list = page.getByRole('list', { name: 'Tài liệu' })
  // The latest changed first, both new to the owner.
  await list.getByText('Chưa đọc').nth(1).waitFor()
  assert.match(await list.getByRole('listitem').first().innerText(), /Báo cáo\/quý/)
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true)
  await page.getByRole('searchbox', { name: 'Tìm tài liệu' }).fill('bao cao')
  await list.getByText('Kế hoạch năm').waitFor({ state: 'detached' })

  await list.getByRole('button', { name: 'Báo cáo/quý' }).click()
  const panel = page.getByRole('dialog', { name: 'Báo cáo/quý' })
  await panel.getByRole('heading', { name: 'Tổng quan', level: 2 }).waitFor()
  await panel.getByRole('heading', { name: 'Chi tiết', level: 3 }).waitFor()
  assert.deepEqual(await findClippedControls(page, '[role=dialog]'), [])
  const [file] = await Promise.all([
    page.waitForEvent('download'),
    panel.getByRole('button', { name: 'Tải về' }).click(),
  ])
  assert.equal(file.suggestedFilename(), 'Báo cáo-quý.md')
  // Opening it counted as reading; a change shows at once and can be undone.
  await page.waitForFunction(async () =>
    (await (await fetch('/api/projects/TL/documents')).json()).every(
      (d: { title: string; unread: boolean }) => d.title !== 'Báo cáo/quý' || !d.unread,
    ),
  )
  await save('Báo cáo/quý', 'Bản mới')
  await page.evaluate(() => window.dispatchEvent(new Event('focus')))
  await panel.getByText('Bản mới').waitFor()
  await panel.getByRole('button', { name: /^Lịch sử/ }).click()
  await page.getByRole('dialog', { name: 'Lịch sử phiên bản' }).getByRole('listitem').nth(1).getByRole('button').click()
  await panel.getByRole('heading', { name: 'Tổng quan' }).waitFor()
  await panel.getByRole('button', { name: 'Khôi phục bản này' }).click()
  await panel.getByText('Đang xem bản cũ').waitFor({ state: 'detached' })
  await panel.getByRole('heading', { name: 'Tổng quan' }).waitFor()

  // Back and forth between the document and its task.
  await panel.getByRole('button', { name: 'TL-1' }).click()
  const detail = page.getByRole('dialog', { name: 'Viết báo cáo' })
  await detail.getByRole('button', { name: 'Báo cáo/quý' }).click()
  await panel.getByRole('button', { name: 'Xóa tài liệu' }).click()
  await page.getByRole('alertdialog').getByRole('button', { name: 'Xác nhận xóa' }).click()
  await panel.waitFor({ state: 'hidden' })
  assert.equal((await app.inject('/api/projects/TL/documents')).json().length, 1)
})

test('a newer server version offers a reload in the header until the page is updated', async (t) => {
  const page = await browser.newPage({ viewport: { width: 320, height: 800 }, hasTouch: true })
  t.after(() => page.close())
  await page.route('**/api/workspace', async (route) => {
    const data = await (await route.fetch()).json()
    await route.fulfill({
      json: {
        ...data,
        version: '99.0.0',
        questions: [
          {
            id: 999,
            taskId: 'VB-1',
            actor: 'codex',
            body: 'Cần chọn màu',
            options: [],
            waiting: false,
            createdAt: new Date().toISOString(),
          },
        ],
      },
    })
  })
  await page.goto(origin + '/#all')
  const reload = page.locator('header').getByRole('button', { name: 'Tải lại trang để dùng VibeBoard v99.0.0' })
  await reload.locator('[data-motion-icon="refresh"] svg').waitFor()
  assert.deepEqual(await findClippedControls(page, 'header:has([data-agent-count])'), [])
  const targets = await page.locator('header:has([data-agent-count]) button').evaluateAll((buttons) =>
    buttons.map((button) => ({
      width: button.getBoundingClientRect().width,
      height: button.getBoundingClientRect().height,
    })),
  )
  assert.equal(targets.length, 6)
  assert.ok(
    targets.every(({ width, height }) => width >= 44 && height >= 44),
    'touch targets stay roomy',
  )
  await page.unroute('**/api/workspace')
  await Promise.all([page.waitForEvent('domcontentloaded'), reload.click()])
  await page.getByRole('button', { name: 'Đã đồng bộ. Bấm để làm mới.' }).waitFor()
  assert.equal(await reload.count(), 0)
})

test('a selected passage of a document gets a note, and what an Agent changed shows word by word', async (t) => {
  await app.inject({ method: 'POST', url: '/api/projects', payload: { id: 'GY', name: 'Góp ý' } })
  t.after(() => app.inject({ method: 'DELETE', url: '/api/projects/GY' }))
  const save = (body: string, resolves: number[] = []) =>
    app.inject({
      method: 'PUT',
      url: '/api/projects/GY/documents',
      payload: { title: 'Bài viết', body, resolves },
      headers: { 'x-actor': 'claude' },
    })
  const filler = Array.from({ length: 36 }, (_, i) => 'Đoạn phụ số ' + i).join('\n\n')
  await save(`# Mở đầu\n\nCâu **giống nhau** ở đây.\n\n${filler}\n\nCâu **giống nhau** ở đây.`)
  const page = await browser.newPage({ viewport: { width: 320, height: 800 }, reducedMotion: 'reduce' })
  t.after(() => page.close())
  await page.goto(origin + '/#GY')
  await page.getByRole('tab', { name: /^Tài liệu/ }).click()
  await page.getByRole('button', { name: 'Bài viết' }).click()
  const panel = page.getByRole('dialog', { name: 'Bài viết', exact: true })
  await panel.getByText('Đoạn phụ số 5').waitFor()
  const lastWord = panel.locator('.rich-text p').last().getByText('giống nhau')
  await lastWord.evaluate((word) => {
    const scroller = word.closest<HTMLElement>('[data-overlay-scroll]')!
    scroller.scrollTop = scroller.scrollHeight - scroller.clientHeight - 26
  })
  await lastWord.dblclick({ position: { x: 8, y: 8 } })
  const action = panel.getByRole('button', { name: 'Góp ý', exact: true })
  await action.waitFor()
  // Check before Playwright can scroll a clipped button into view on click.
  assert.ok(
    await action.evaluate((button) => {
      const box = button.getBoundingClientRect()
      const viewport = button.closest('[data-overlay-scroll]')!.getBoundingClientRect()
      return (
        box.bottom <= viewport.bottom &&
        box.top >= viewport.top &&
        button.contains(document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2))
      )
    }),
  )
  // The last of two passages that read the same, across bold text.
  const select = () =>
    page.evaluate(() => {
      const paragraph = [...document.querySelectorAll('.rich-text p')].at(-1)!
      window.getSelection()!.selectAllChildren(paragraph)
    })
  await select()
  await panel.getByRole('button', { name: 'Góp ý', exact: true }).click()
  // Escape leaves the note and not the document.
  await panel.getByRole('textbox', { name: 'Góp ý' }).waitFor()
  await page.keyboard.press('Escape')
  await panel.getByRole('textbox', { name: 'Góp ý' }).waitFor({ state: 'detached' })
  assert.equal(await panel.isVisible(), true)
  await page.evaluate(() => window.getSelection()!.removeAllRanges())
  // A native paragraph selection at the very end can extend into the sheet footer.
  await lastWord.click({ clickCount: 3, position: { x: 8, y: 8 } })
  await action.waitFor()
  const scroller = panel.locator('[data-overlay-scroll]')
  const scrollMetrics = () => scroller.evaluate((el) => [el.scrollHeight, el.scrollTop])
  const beforeWriting = await scrollMetrics()
  await action.click()
  const draft = panel.getByRole('textbox', { name: 'Góp ý' })
  await draft.fill('Viết khác đi')
  assert.deepEqual(await scrollMetrics(), beforeWriting)
  const note = panel.locator('[data-passage-note]')
  const notePosition = await note.boundingBox()
  const selectedPosition = await lastWord.boundingBox()
  assert(notePosition && selectedPosition)
  // The form opens right above the final passage, rather than at the far end of the sheet.
  const distance = selectedPosition.y - (notePosition.y + notePosition.height)
  assert(distance >= 0 && distance <= 24, `The note is ${distance}px away from its passage`)
  await scroller.evaluate((el) => el.scrollBy(0, -200))
  assert.ok((await scrollMetrics())[1]! < beforeWriting[1]!)
  const visibleNote = await note.boundingBox()
  const readingArea = await scroller.boundingBox()
  assert(visibleNote && readingArea)
  assert(visibleNote.y >= readingArea.y && visibleNote.y + visibleNote.height <= readingArea.y + readingArea.height)
  assert.equal(await draft.inputValue(), 'Viết khác đi')
  await panel.getByRole('button', { name: 'Lưu góp ý' }).click()
  await panel.getByText('1 góp ý chờ Agent sửa').waitFor()
  assert.equal(await panel.evaluate((el) => el.scrollWidth <= el.clientWidth), true)
  const [info] = (await app.inject('/api/projects/GY/documents')).json()
  const { notes } = (await app.inject('/api/documents/' + info.id)).json()
  assert.equal(notes[0].quote, 'Câu giống nhau ở đây.')
  // Marked where it was selected, not where the same words come first.
  const marked = await page.evaluate(() => {
    const [range] = [...CSS.highlights.get('document-notes')!] as Range[]
    const last = [...document.querySelectorAll('.rich-text p')].at(-1)!
    return { text: range!.toString(), last: last.contains(range!.startContainer) }
  })
  assert.deepEqual(marked, { text: 'Câu giống nhau ở đây.', last: true })

  await save(`# Mở đầu\n\nCâu **giống nhau** ở đây.\n\n${filler}\n\nCâu **khác hẳn** ở đây.\n\nThêm một đoạn.`, [
    notes[0].id,
  ])
  await page.evaluate(() => window.dispatchEvent(new Event('focus')))
  await panel.getByRole('button', { name: 'Đã xử lý (1)' }).waitFor()
  await panel.getByRole('button', { name: 'Xem thay đổi' }).click()
  await panel.locator('del', { hasText: 'giống nhau' }).waitFor()
  await panel.locator('ins', { hasText: 'khác hẳn' }).waitFor()
  await panel.locator('ins', { hasText: 'Thêm một đoạn.' }).waitFor()
  await panel.getByText('đoạn không đổi').waitFor()
  assert.equal(await panel.getByText('Đoạn phụ số 2').count(), 0)
})

test('passage feedback follows its text and fits the reading area at both screen edges', async (t) => {
  await app.inject({ method: 'POST', url: '/api/projects', payload: { id: 'NEAR', name: 'Góp ý cạnh đoạn chọn' } })
  t.after(() => app.inject({ method: 'DELETE', url: '/api/projects/NEAR' }))
  await app.inject({
    method: 'PUT',
    url: '/api/projects/NEAR/documents',
    payload: {
      title: 'Đọc và góp ý',
      body: Array.from({ length: 40 }, (_, i) => `Đoạn ${i}: Nội dung để đọc và góp ý ngay tại đây.`).join('\n\n'),
    },
    headers: { 'x-actor': 'codex' },
  })
  for (const width of [1440, 320]) {
    const page = await browser.newPage({
      viewport: { width, height: 900 },
      reducedMotion: width === 320 ? 'reduce' : 'no-preference',
    })
    t.after(() => page.close())
    await page.goto(origin + '/#NEAR')
    await page.getByRole('tab', { name: /^Tài liệu/ }).click()
    await page.getByRole('button', { name: 'Đọc và góp ý' }).click()
    const panel = page.getByRole('dialog', { name: 'Đọc và góp ý', exact: true })
    const scroller = panel.locator('[data-overlay-scroll]')
    for (const index of [0, 20, 39]) {
      const paragraph = panel.locator('.rich-text p').nth(index)
      await paragraph.evaluate((el) => el.scrollIntoView({ block: 'center' }))
      await paragraph.click({ clickCount: 3, position: { x: 30, y: 8 } })
      await panel.getByRole('button', { name: 'Góp ý', exact: true }).click()
      const note = panel.locator('[data-passage-note]')
      const draft = note.getByRole('textbox', { name: 'Góp ý' })
      await draft.fill('Giữ bản nháp khi cuộn')
      const box = await note.boundingBox()
      const text = await paragraph.boundingBox()
      const area = await scroller.boundingBox()
      assert(box && text && area)
      assert(box.x >= area.x && box.x + box.width <= area.x + area.width)
      assert(box.y >= area.y && box.y + box.height <= area.y + area.height)
      const above = text.y - (box.y + box.height)
      const below = box.y - (text.y + text.height)
      assert((above >= 0 && above <= 24) || (below >= 0 && below <= 24), `Detached at ${width}px, paragraph ${index}`)
      if (index === 20) {
        await scroller.evaluate((el) => el.scrollBy(0, 60))
        await page.waitForFunction(
          ({ y }) => Math.abs(document.querySelector('[data-passage-note]')!.getBoundingClientRect().top - y + 60) < 2,
          { y: box.y },
        )
        assert.equal(await draft.inputValue(), 'Giữ bản nháp khi cuộn')
      }
      await draft.press('Escape')
      await page.getByRole('button', { name: 'Bỏ thay đổi', exact: true }).click()
      await note.waitFor({ state: 'detached' })
      assert.equal(await panel.isVisible(), true)
    }
    await page.close()
  }
})
