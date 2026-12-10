import assert from 'node:assert/strict'
import { after, before, test } from 'node:test'
import { chromium, type Browser, type Page } from 'playwright'
import { buildApp } from '../../api/src/app.ts'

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

async function dragToLane(page: Page, id: string, target: string) {
  const card = page.locator('[data-task="' + id + '"]')
  await card.hover()
  const handle = await card.getByRole('button', { name: 'Di chuyển ' + id }).boundingBox()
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

  await page.emulateMedia({ colorScheme: 'dark' })
  await page.locator('html.dark').waitFor()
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

  const sendBack = drawer.getByRole('button', { name: 'Trả lại để sửa' })
  await sendBack.click()
  await drawer.getByText('Nhập nội dung bình luận.').waitFor()
  await drawer.getByRole('textbox', { name: 'Bình luận' }).fill('Thiếu dấu chấm cuối câu.')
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

  await status.click()
  const panel = page.getByRole('dialog', { name: 'Agent' })
  await panel.getByText('claude-code').waitFor()
  await panel.getByText('site').waitFor()
  await panel.getByRole('button', { name: /chuyển từ Cần làm sang Đang làm/ }).click()
  await page.getByRole('dialog', { name: 'Viết trang giới thiệu' }).waitFor()
  await page.keyboard.press('Escape')
  await page.getByRole('dialog', { name: 'Viết trang giới thiệu' }).waitFor({ state: 'hidden' })

  await app.inject({ method: 'DELETE', url: '/api/agents/' + sessionId })
  await page.evaluate(() => window.dispatchEvent(new Event('focus')))
  await page.getByRole('button', { name: /^Trạng thái Agent: claude hoạt động/ }).waitFor()
})
