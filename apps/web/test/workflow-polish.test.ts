import assert from 'node:assert/strict'
import { after, before, test } from 'node:test'
import { chromium, type Browser } from 'playwright'
import { buildApp } from '../../api/src/app.ts'

const app = buildApp({ database: ':memory:' })
let browser: Browser
let origin: string
const actor = { 'x-actor': 'codex' }

before(async () => {
  origin = await app.listen({ host: '127.0.0.1', port: 0 })
  browser = await chromium.launch({ channel: 'chrome' })
})
after(async () => {
  await browser?.close()
  await app.close()
})

test('document drafts guard every exit and keep the selected passage while newer text arrives', async (t) => {
  for (const width of [320, 1280]) {
    const projectId = 'NOTE' + width
    await app.inject({ method: 'POST', url: '/api/projects', payload: { id: projectId, name: 'Góp ý' } })
    t.after(() => app.inject({ method: 'DELETE', url: '/api/projects/' + projectId }))
    const save = async (body: string) =>
      (
        await app.inject({
          method: 'PUT',
          url: `/api/projects/${projectId}/documents`,
          headers: actor,
          payload: { title: 'Bài viết', body },
        })
      ).json()
    await save('# Bản đầu\n\nNội dung trước.')
    const doc = await save('# Bản đang đọc\n\nĐoạn cần góp ý giữ nguyên.')
    const page = await browser.newPage({ viewport: { width, height: 800 }, reducedMotion: 'reduce' })
    t.after(() => page.close())
    await page.goto(origin + '/#' + projectId)
    await page.getByRole('tab', { name: /^Tài liệu/ }).click()
    await page.getByRole('button', { name: 'Bài viết', exact: true }).click()
    const panel = page.getByRole('dialog', { name: 'Bài viết', exact: true })
    await panel.getByRole('button', { name: 'Góp ý cả tài liệu', exact: true }).click()
    const field = panel.getByRole('textbox', { name: 'Góp ý cả tài liệu', exact: true })
    await field.fill('Bản nháp cần giữ')
    const keep = page.getByRole('button', { name: 'Tiếp tục sửa', exact: true })
    for (const exit of ['close', 'escape', 'history', 'changes', ...(width > 320 ? ['outside'] : [])]) {
      if (exit === 'close') await panel.getByRole('button', { name: 'Đóng', exact: true }).click()
      else if (exit === 'escape') await field.press('Escape')
      else if (exit === 'outside') await page.mouse.click(10, 300)
      else if (exit === 'history') {
        await panel.getByRole('button', { name: /^Lịch sử/ }).click()
        await page.getByRole('dialog', { name: 'Lịch sử phiên bản' }).getByRole('button', { name: /Bản 1/ }).click()
      } else await panel.getByRole('button', { name: 'Xem thay đổi', exact: true }).click()
      await keep.click()
      await keep.waitFor({ state: 'hidden' })
      assert.equal(await field.inputValue(), 'Bản nháp cần giữ')
      await panel.getByRole('heading', { name: 'Bản đang đọc', exact: true }).waitFor()
    }
    await panel.getByRole('button', { name: 'Lưu góp ý', exact: true }).click()
    await field.waitFor({ state: 'hidden' })
    assert.equal((await app.inject('/api/documents/' + doc.id)).json().notes[0].body, 'Bản nháp cần giữ')

    await panel
      .locator('.rich-text p')
      .filter({ hasText: 'Đoạn cần góp ý' })
      .evaluate((p) => {
        const range = document.createRange()
        range.selectNodeContents(p)
        const selection = window.getSelection()!
        selection.removeAllRanges()
        selection.addRange(range)
        document.dispatchEvent(new Event('selectionchange'))
      })
    await panel.getByRole('button', { name: 'Góp ý', exact: true }).click()
    const passage = panel.getByRole('textbox', { name: 'Góp ý', exact: true })
    await passage.fill('Giữ đúng đoạn đã chọn')
    await save('# Bản mới từ Agent\n\nNội dung này đã được thay đổi.')
    const refreshed = page.waitForResponse((response) => response.url().endsWith('/api/workspace'))
    await page.evaluate(() => window.dispatchEvent(new Event('focus')))
    await refreshed
    await panel.getByRole('heading', { name: 'Bản đang đọc', exact: true }).waitFor()
    await passage.press('Escape')
    await keep.click()
    await keep.waitFor({ state: 'hidden' })
    assert.equal(await passage.inputValue(), 'Giữ đúng đoạn đã chọn')
    assert.equal(await panel.locator('[data-passage-note] blockquote').innerText(), 'Đoạn cần góp ý giữ nguyên.')
    await panel.getByRole('button', { name: 'Lưu góp ý', exact: true }).click()
    await passage.waitFor({ state: 'hidden' })
    const saved = (await app.inject('/api/documents/' + doc.id)).json().notes.at(-1)
    assert.equal(saved.quote, 'Đoạn cần góp ý giữ nguyên.')
    assert.equal(saved.body, 'Giữ đúng đoạn đã chọn')
    await panel.getByRole('heading', { name: 'Bản mới từ Agent', exact: true }).waitFor()

    await panel.getByRole('button', { name: 'Góp ý cả tài liệu', exact: true }).click()
    await field.fill('Bỏ bản nháp này')
    await panel.getByRole('button', { name: /^Lịch sử/ }).click()
    await page.getByRole('dialog', { name: 'Lịch sử phiên bản' }).getByRole('button', { name: /Bản 1/ }).click()
    await page.getByRole('button', { name: 'Bỏ thay đổi', exact: true }).click()
    await panel.getByRole('heading', { name: 'Bản đầu', exact: true }).waitFor()
    await panel.getByRole('button', { name: 'Đóng', exact: true }).click()
    await panel.waitFor({ state: 'hidden' })
  }
})

test('active filters stay visible across views, restore on reload and clear individually by keyboard', async (t) => {
  await app.inject({ method: 'POST', url: '/api/projects', payload: { id: 'CHIP', name: 'Bộ lọc' } })
  t.after(() => app.inject({ method: 'DELETE', url: '/api/projects/CHIP' }))
  await app.inject({
    method: 'POST',
    url: '/api/projects/CHIP/tasks',
    payload: { title: 'Công việc thật', status: 'review', priority: 'high', assignee: 'agent' },
  })
  const page = await browser.newPage({ viewport: { width: 320, height: 800 }, reducedMotion: 'reduce' })
  t.after(() => page.close())
  await page.goto(origin + '/?a=agent&p=high&q=khongtimthay#CHIP')
  const chips = page.getByRole('group', { name: 'Điều kiện đang lọc' })
  await chips.getByRole('button', { name: 'Bỏ lọc Phụ trách: Agent', exact: true }).waitFor()
  await page.getByText(/Đang lọc:.*khongtimthay/).waitFor()
  await page.getByRole('tab', { name: 'Danh sách' }).click()
  await chips.getByRole('button', { name: 'Bỏ lọc Ưu tiên: Cao', exact: true }).waitFor()
  await page.reload()
  await chips.getByRole('button', { name: 'Bỏ lọc Tìm: khongtimthay', exact: true }).press('Enter')
  await page.getByRole('table').getByRole('button', { name: 'Công việc thật', exact: true }).waitFor()
  assert.equal(await chips.getByRole('button').count(), 3)
  assert.equal(await chips.evaluate((el) => el.scrollWidth <= el.clientWidth), true)
  await page.goto(origin + '/?a=agent&p=high#review')
  await page.reload()
  await chips.getByRole('button', { name: 'Bỏ lọc Ưu tiên: Cao', exact: true }).press('Enter')
  assert.equal(new URL(page.url()).searchParams.has('p'), false)
  await chips.getByRole('button', { name: 'Xóa tất cả', exact: true }).press('Enter')
  await chips.waitFor({ state: 'hidden' })
  assert.equal(
    await page.getByRole('searchbox', { name: 'Tìm công việc' }).evaluate((el) => el === document.activeElement),
    true,
  )
  assert.equal(new URL(page.url()).search, '')
})

test('review actions stay together, preserve return drafts on failure, and compact properties reveal all values', async (t) => {
  for (const width of [320, 390, 1280]) {
    const id = 'BACK' + width
    await app.inject({ method: 'POST', url: '/api/projects', payload: { id, name: 'Chi tiết' } })
    t.after(() => app.inject({ method: 'DELETE', url: '/api/projects/' + id }))
    const milestone = 'Mốc chuẩn bị phát hành với tên dài'
    const label = 'Giao diện và trải nghiệm'
    await app.inject({ method: 'POST', url: `/api/projects/${id}/milestones`, payload: { name: milestone } })
    await app.inject({ method: 'POST', url: `/api/projects/${id}/labels`, payload: { name: label } })
    await app.inject({
      method: 'POST',
      url: `/api/projects/${id}/tasks`,
      headers: actor,
      payload: {
        title: 'Sửa trang giới thiệu',
        description: 'Mở đầu mô tả cần đọc ngay.\n\n' + 'Nội dung chi tiết.\n\n'.repeat(40),
        result: 'Đã làm.',
        status: 'review',
        assignee: 'agent',
        priority: 'high',
        milestone,
        labels: [label],
        dueDate: '2099-12-15',
      },
    })
    const page = await browser.newPage({ viewport: { width, height: 800 }, reducedMotion: 'reduce' })
    t.after(() => page.close())
    await page.goto(origin + '/#' + id)
    await page.locator(`[data-task="${id}-1"] .task-title`).click()
    const panel = page.getByRole('dialog', { name: 'Sửa trang giới thiệu' })
    const back = panel.getByRole('button', { name: 'Trả lại', exact: true })
    const approve = panel.getByRole('button', { name: 'Duyệt hoàn tất', exact: true })
    await back.waitFor()
    const a = (await back.boundingBox())!,
      b = (await approve.boundingBox())!
    assert.ok(a.y >= 0 && a.y + a.height <= 800 && Math.abs(a.y - b.y) < 2)
    const opening = (await panel.getByText('Mở đầu mô tả cần đọc ngay.', { exact: true }).boundingBox())!
    assert.ok(opening.y + opening.height < a.y, 'description starts in the opening viewport')
    if (width < 640) {
      await panel.getByRole('button', { name: 'Thông tin thêm', exact: true }).press('Enter')
      await panel.getByText(milestone, { exact: true }).first().waitFor()
    }
    assert.equal(await panel.evaluate((el) => el.scrollWidth <= el.clientWidth), true)
    await back.press('Enter')
    const submit = panel.getByRole('button', { name: 'Gửi và trả lại', exact: true })
    await submit.click()
    const reason = panel.getByRole('textbox', { name: 'Lý do trả lại', exact: true })
    await panel.getByText('Nhập lý do trả lại.', { exact: true }).waitFor()
    assert.equal(await reason.evaluate((el) => el === document.activeElement), true)
    await reason.fill('Cần chỉnh khoảng cách trong header.')
    await panel.getByRole('button', { name: 'Đóng', exact: true }).click()
    await page.getByRole('button', { name: 'Tiếp tục sửa', exact: true }).click()
    await page.getByRole('button', { name: 'Tiếp tục sửa', exact: true }).waitFor({ state: 'hidden' })
    assert.equal(await reason.inputValue(), 'Cần chỉnh khoảng cách trong header.')
    await page.route(`**/api/tasks/${id}-1`, (route) =>
      route.request().method() === 'PATCH'
        ? route.fulfill({ status: 409, json: { error: 'Công việc vừa được cập nhật.' } })
        : route.continue(),
    )
    await submit.click()
    await panel.getByText('Công việc vừa được cập nhật.', { exact: true }).waitFor()
    assert.equal(await reason.inputValue(), 'Cần chỉnh khoảng cách trong header.')
    await page.unroute(`**/api/tasks/${id}-1`)
    await submit.click()
    await panel.waitFor({ state: 'hidden' })
    const events = (await app.inject(`/api/tasks/${id}-1/events`)).json()
    assert.equal(events.at(-1).body, 'Cần chỉnh khoảng cách trong header.')
    assert.equal((await app.inject(`/api/tasks/${id}-1`)).json().status, 'in_progress')
  }
})

test('optional task fields keep values when folded, reveal validation errors and reopen saved handoff data', async (t) => {
  await app.inject({ method: 'POST', url: '/api/projects', payload: { id: 'FORM', name: 'Biểu mẫu' } })
  t.after(() => app.inject({ method: 'DELETE', url: '/api/projects/FORM' }))
  const page = await browser.newPage({ viewport: { width: 320, height: 800 }, reducedMotion: 'reduce' })
  t.after(() => page.close())
  await page.goto(origin + '/#FORM')
  await page.getByRole('button', { name: 'Thêm công việc' }).first().click()
  const panel = page.getByRole('dialog', { name: 'Thêm công việc', exact: true })
  const extras = panel.getByRole('button', { name: /^Thông tin bổ sung/ })
  const handoff = panel.getByRole('button', { name: /^Kết quả và cách kiểm tra/ })
  assert.equal(await extras.getAttribute('aria-expanded'), 'false')
  assert.equal(await handoff.getAttribute('aria-expanded'), 'false')
  await panel.getByRole('textbox', { name: 'Tiêu đề', exact: true }).fill('Tạo việc gọn')
  await extras.press('Enter')
  await panel.getByLabel('Hạn chót').fill('2099-12-15')
  await extras.press('Enter')
  assert.match(await extras.innerText(), /15\/12\/2099/)
  await handoff.press('Enter')
  const verify = panel.getByRole('textbox', { name: 'Cách kiểm tra', exact: true })
  await verify.fill('Mở trang để kiểm tra.')
  await handoff.press('Enter')
  await page.route('**/api/projects/FORM/tasks', (route) =>
    route.fulfill({
      status: 400,
      json: { error: 'Chưa lưu được.', issues: [{ field: 'verify', message: 'Bổ sung cách kiểm tra.' }] },
    }),
  )
  await panel.getByRole('button', { name: 'Tạo công việc', exact: true }).click()
  await panel.getByText('Bổ sung cách kiểm tra.', { exact: true }).waitFor()
  assert.equal(await handoff.getAttribute('aria-expanded'), 'true')
  assert.equal(await verify.evaluate((el) => el === document.activeElement), true)
  await verify.fill('Mở trang, kiểm tra trên điện thoại.')
  assert.equal(await handoff.getAttribute('aria-expanded'), 'true', 'fixing the error keeps the field open')
  await page.unroute('**/api/projects/FORM/tasks')
  await panel.getByRole('button', { name: 'Tạo công việc', exact: true }).click()
  await panel.waitFor({ state: 'hidden' })
  const saved = (await app.inject('/api/tasks/FORM-1')).json()
  assert.equal(saved.dueDate, '2099-12-15')
  assert.equal(saved.verify, 'Mở trang, kiểm tra trên điện thoại.')
  await page.locator('[data-task="FORM-1"] .task-title').click()
  await page.getByRole('button', { name: 'Chỉnh sửa', exact: true }).click()
  const edit = page.getByRole('dialog', { name: 'Chỉnh sửa công việc', exact: true })
  assert.equal(
    await edit.getByRole('button', { name: /^Kết quả và cách kiểm tra/ }).getAttribute('aria-expanded'),
    'true',
  )
  await edit.getByRole('textbox', { name: 'Cách kiểm tra', exact: true }).waitFor()
  assert.equal(await edit.evaluate((el) => el.scrollWidth <= el.clientWidth), true)
})

test('deadline sorting keeps undated tasks last in both directions and carries dates into the compact list', async (t) => {
  await app.inject({ method: 'POST', url: '/api/projects', payload: { id: 'DATES', name: 'Hạn chót' } })
  t.after(() => app.inject({ method: 'DELETE', url: '/api/projects/DATES' }))
  for (const payload of [
    { title: 'Chưa có hạn' },
    { title: 'Tương lai', dueDate: '2099-12-15' },
    { title: 'Quá hạn', dueDate: '2020-01-02' },
    { title: 'Đã xong', dueDate: '2021-01-02', status: 'done' },
  ]) {
    await app.inject({ method: 'POST', url: '/api/projects/DATES/tasks', payload, headers: { 'x-actor': 'me' } })
  }
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 }, reducedMotion: 'reduce' })
  t.after(() => page.close())
  await page.goto(origin + '/#DATES')
  await page.getByRole('tab', { name: 'Danh sách', exact: true }).click()
  const table = page.getByRole('table', { name: 'Danh sách công việc' })
  const sort = table.getByRole('button', { name: 'Hạn chót', exact: true })
  const titles = () => table.locator('tbody tr button').allTextContents()
  await sort.press('Enter')
  assert.deepEqual(await titles(), ['Quá hạn', 'Đã xong', 'Tương lai', 'Chưa có hạn'])
  await sort.press('Enter')
  assert.deepEqual(await titles(), ['Tương lai', 'Đã xong', 'Quá hạn', 'Chưa có hạn'])
  await page.reload()
  await table.waitFor()
  assert.deepEqual(await titles(), ['Tương lai', 'Đã xong', 'Quá hạn', 'Chưa có hạn'])
  await page.setViewportSize({ width: 320, height: 800 })
  await page.getByRole('combobox', { name: 'Sắp xếp theo' }).waitFor()
  await page.getByRole('button', { name: 'Muộn trước', exact: true }).press('Enter')
  assert.deepEqual(await titles(), ['Quá hạn', 'Đã xong', 'Tương lai', 'Chưa có hạn'])
  await table
    .getByRole('row')
    .filter({ has: page.getByRole('button', { name: 'Quá hạn', exact: true }) })
    .getByText('Quá hạn · 2/1/2020', { exact: true })
    .waitFor()
  assert.equal(
    await table
      .getByRole('row')
      .filter({ has: page.getByRole('button', { name: 'Đã xong', exact: true }) })
      .locator('[data-overdue]')
      .count(),
    0,
  )
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true)
})

test('project settings distinguish saved labels from unsaved general information, including failed saves', async (t) => {
  await app.inject({ method: 'POST', url: '/api/projects', payload: { id: 'SAVES', name: 'Tên cũ' } })
  t.after(() => app.inject({ method: 'DELETE', url: '/api/projects/SAVES' }))
  const page = await browser.newPage({ viewport: { width: 320, height: 800 }, reducedMotion: 'reduce' })
  t.after(() => page.close())
  await page.goto(origin + '/#SAVES')
  await page.getByRole('button', { name: 'Cài đặt dự án', exact: true }).click()
  const panel = page.getByRole('dialog', { name: 'Cài đặt dự án', exact: true })
  await panel.getByRole('textbox', { name: 'Tên dự án', exact: true }).fill('Tên chưa lưu')
  await panel.getByRole('button', { name: /^Mốc và nhãn/ }).press('Enter')
  await panel.getByRole('button', { name: 'Thêm nhãn', exact: true }).click()
  await panel.getByRole('textbox', { name: 'Tên nhãn mới', exact: true }).fill('Nhãn đã lưu')
  await page.route('**/api/projects/SAVES/labels', (route) =>
    route.request().method() === 'POST'
      ? route.fulfill({ status: 500, json: { error: 'Chưa kết nối được.' } })
      : route.continue(),
  )
  await panel.getByRole('button', { name: 'Lưu nhãn', exact: true }).click()
  await panel.getByText('Chưa kết nối được.', { exact: true }).waitFor()
  assert.equal(await page.getByText('Đã lưu thay đổi ở Nhãn.', { exact: true }).count(), 0)
  assert.equal(await panel.getByRole('textbox', { name: 'Tên nhãn mới' }).inputValue(), 'Nhãn đã lưu')
  await page.unroute('**/api/projects/SAVES/labels')
  await panel.getByRole('button', { name: 'Lưu nhãn', exact: true }).click()
  await page.getByText('Đã lưu thay đổi ở Nhãn.', { exact: true }).waitFor()
  await panel.getByText(/Thông tin chung chưa lưu/).waitFor()
  assert.equal(await panel.getByRole('textbox', { name: 'Tên dự án', exact: true }).inputValue(), 'Tên chưa lưu')
  assert.equal(await panel.evaluate((el) => el.scrollWidth <= el.clientWidth), true)
  await panel.getByRole('button', { name: 'Đóng', exact: true }).click()
  await page.getByRole('button', { name: 'Bỏ thay đổi', exact: true }).click()
  await panel.waitFor({ state: 'hidden' })
  const workspace = (await app.inject('/api/workspace')).json()
  assert.equal(workspace.projects.find((p: { id: string }) => p.id === 'SAVES').name, 'Tên cũ')
  assert.equal(workspace.labels.find((l: { projectId: string }) => l.projectId === 'SAVES').name, 'Nhãn đã lưu')
})

test('header icons keep looping after a full cycle and pause when hidden or motion is reduced', async (t) => {
  const { readFile } = await import('node:fs/promises')
  const assets = ['ai-square-spark', 'sun', 'moon', 'cloud-check']
  const durations = await Promise.all(
    assets.map(async (name) => {
      const data = JSON.parse(
        await readFile(new URL('../src/assets/iconly/motion/' + name + '.json', import.meta.url), 'utf8'),
      )
      return ((data.op - data.ip) / data.fr) * 1000
    }),
  )
  const page = await browser.newPage({
    viewport: { width: 1280, height: 800 },
    colorScheme: 'light',
    reducedMotion: 'no-preference',
  })
  t.after(() => page.close())
  await page.goto(origin)
  const icons = page.locator(
    '[data-motion-icon="aiSquareSpark"], [data-motion-icon="sun"], [data-motion-icon="cloudCheck"]',
  )
  for (const name of ['aiSquareSpark', 'sun', 'cloudCheck'])
    await page.locator(`[data-motion-icon="${name}"] svg`).waitFor()
  const frames = () =>
    icons.evaluateAll(async (elements) => {
      const seen = elements.map(() => new Set<string>())
      for (let i = 0; i < 90; i++) {
        await new Promise(requestAnimationFrame)
        elements.forEach((element, index) => seen[index]!.add(element.innerHTML))
      }
      return seen.map((set) => set.size)
    })
  await page.waitForTimeout(Math.max(...durations) + 200)
  assert.ok(
    (await frames()).every((count) => count > 1),
    'every header icon keeps moving without hover',
  )
  await page.evaluate(() => {
    Object.defineProperty(document, 'hidden', { configurable: true, value: true })
    document.dispatchEvent(new Event('visibilitychange'))
  })
  assert.deepEqual(await frames(), [1, 1, 1], 'background tabs pause loops')
  await page.evaluate(() => {
    Object.defineProperty(document, 'hidden', { configurable: true, value: false })
    document.dispatchEvent(new Event('visibilitychange'))
  })
  assert.ok(
    (await frames()).every((count) => count > 1),
    'returning to the tab resumes loops',
  )
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.evaluate(() => new Promise(requestAnimationFrame))
  assert.deepEqual(await frames(), [1, 1, 1], 'reduced motion freezes all header loops')
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await page.getByRole('button', { name: 'Giao diện tối', exact: true }).click()
  const moon = page.locator('[data-motion-icon="moon"]')
  await moon.locator('svg').waitFor()
  await page.waitForTimeout(durations[2]! + 100)
  const moving = await moon.evaluate(async (element) => {
    const seen = new Set<string>()
    for (let i = 0; i < 90; i++) {
      await new Promise(requestAnimationFrame)
      seen.add(element.innerHTML)
    }
    return seen.size
  })
  assert.ok(moving > 1, 'the night icon also repeats')
})
