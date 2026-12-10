import assert from 'node:assert/strict'
import { after, before, test } from 'node:test'
import { chromium, type Browser, type Locator, type Page } from 'playwright'
import { buildApp } from '../../api/src/app.ts'

const app = buildApp({ database: ':memory:', seedDemo: false })
let origin: string
let browser: Browser

before(async () => {
  await app.inject({ method: 'POST', url: '/api/projects', payload: { id: 'PTR', name: 'Bảng thử' } })
  await app.inject({ method: 'POST', url: '/api/projects/PTR/tasks', payload: { title: 'Kiểm tra thao tác' } })
  origin = await app.listen({ host: '127.0.0.1', port: 0 })
  browser = await chromium.launch({ channel: 'chrome' })
})

after(async () => {
  await browser?.close()
  await app.close()
})

async function center(target: Locator) {
  const box = await target.boundingBox()
  assert.ok(box)
  return { x: Math.round(box.x + box.width / 2), y: Math.round(box.y + box.height / 2) }
}

// Measure the SVG's *painted* tip after ancestor transforms, independently of the CSS pointer coordinates.
async function tipAt(page: Page, x: number, y: number, tolerance: number) {
  await page.waitForFunction(
    ({ x, y, tolerance }) => {
      const arrow = document.querySelector<SVGPathElement>('[data-smooth-cursor] path')
      const matrix = arrow?.getScreenCTM()
      if (!arrow || !matrix || !arrow.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true })) return false
      const tip = arrow.getPointAtLength(0).matrixTransform(matrix)
      return Math.hypot(tip.x - x, tip.y - y) <= tolerance
    },
    { x, y, tolerance },
    { timeout: 3000 },
  )
}

async function pressedAt(page: Page, x: number, y: number) {
  await page.locator('[data-smooth-cursor="pressed"]').waitFor()
  await tipAt(page, x, y, 0.1)
  assert.equal(
    await page.evaluate(({ x, y }) => getComputedStyle(document.elementFromPoint(x, y)!).cursor, { x, y }),
    'none',
  )
}

/** The page's own I-beam is drawn over a text field, and the system cursor stays hidden there. */
async function textAt(page: Page, x: number, y: number) {
  await page.locator('[data-smooth-cursor="text"]').waitFor()
  assert.equal(
    await page.evaluate(({ x, y }) => getComputedStyle(document.elementFromPoint(x, y)!).cursor, { x, y }),
    'none',
  )
}

async function nativeAt(page: Page, x: number, y: number) {
  await page.waitForFunction(
    ({ x, y }) => {
      const target = document.elementFromPoint(x, y)
      const cursor = document.querySelector('[data-smooth-cursor] path')
      return (
        target &&
        getComputedStyle(target).cursor !== 'none' &&
        !cursor?.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true })
      )
    },
    { x, y },
    { timeout: 3000 },
  )
}

test('the mouse arrow turns without missing a button and stays custom throughout a left press and a Kanban drag', async (t) => {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } })
  t.after(() => page.close())
  await page.goto(origin + '/#PTR')
  const lane = page.locator('[data-lane="in_progress"]')
  const box = await lane.boundingBox()
  assert.ok(box)
  const x = Math.round(box.x + box.width / 2),
    y = Math.round(box.y + box.height - 16)
  await page.mouse.move(x - 35, y)
  await page.mouse.move(x + 35, y, { steps: 6 })
  await tipAt(page, x + 35, y, 2)
  const arrow = page.locator('[data-smooth-cursor] path').first()
  const angle = await arrow.evaluate((e) => {
    const m = (e as SVGPathElement).getScreenCTM()!
    return Math.atan2(m.b, m.a)
  })
  await page.mouse.move(x - 35, y, { steps: 6 })
  await page.waitForFunction(
    (previous) => {
      const m = document.querySelector<SVGPathElement>('[data-smooth-cursor] path')?.getScreenCTM()
      return m && Math.abs(Math.atan2(m.b, m.a) - previous) > 0.08
    },
    angle,
    { timeout: 3000 },
  )
  await tipAt(page, x - 35, y, 2)

  const add = page.getByRole('button', { name: 'Thêm công việc', exact: true }).first()
  const button = await add.boundingBox()
  assert.ok(button)
  const bx = Math.ceil(button.x) + 2,
    by = Math.round(button.y + button.height / 2)
  await page.mouse.move(bx, by)
  await tipAt(page, bx, by, 0.1)
  assert.equal(await add.evaluate((el, p) => el.contains(document.elementFromPoint(p.x, p.y)), { x: bx, y: by }), true)
  assert.equal(
    await page.evaluate(({ x, y }) => getComputedStyle(document.elementFromPoint(x, y)!).cursor, { x: bx, y: by }),
    'none',
  )
  await page.mouse.down()
  await pressedAt(page, bx, by)
  await page.mouse.up()
  const form = page.getByRole('dialog', { name: 'Thêm công việc' })
  const title = form.getByRole('textbox', { name: 'Tiêu đề' })
  const close = form.getByRole('button', { name: 'Đóng', exact: true }).first()
  await close.hover()
  const closePoint = await center(close)
  await tipAt(page, closePoint.x, closePoint.y, 0.1)
  await title.hover()
  const input = await center(title)
  await page.mouse.move(input.x, input.y)
  await textAt(page, input.x, input.y)
  // Selecting text keeps the I-beam, and typing never brings the system cursor back.
  await page.mouse.down()
  await textAt(page, input.x, input.y)
  await page.mouse.up()
  await page.keyboard.type('abc')
  await textAt(page, input.x, input.y)
  await title.fill('')
  await page.keyboard.press('Escape')
  await form.waitFor({ state: 'hidden' })

  // Keys and a right click leave the arrow where it is.
  await page.mouse.move(bx, by)
  await tipAt(page, bx, by, 0.1)
  await page.keyboard.press('/')
  await page.keyboard.press('Escape')
  await tipAt(page, bx, by, 0.1)
  await page.mouse.click(bx, by, { button: 'right' })
  await tipAt(page, bx, by, 0.1)
  await page.keyboard.press('Escape')

  // A disabled control gets a dimmed arrow, still the page's own.
  await page.evaluate(() => {
    const off = document.createElement('button')
    off.id = 'off'
    off.disabled = true
    off.textContent = 'Không dùng được'
    off.style.cssText = 'position:fixed;left:8px;bottom:8px;z-index:50'
    document.body.append(off)
  })
  const off = await center(page.locator('#off'))
  await page.mouse.move(off.x, off.y)
  await page.locator('[data-smooth-cursor="arrow"][data-dimmed]').waitFor()
  await tipAt(page, off.x, off.y, 0.1)
  await page.evaluate(() => document.getElementById('off')?.remove())

  const handle = page.getByRole('button', { name: 'Di chuyển PTR-1' })
  await page.locator('[data-task="PTR-1"]').hover()
  const grip = await center(handle)
  await page.mouse.move(grip.x, grip.y)
  await page.mouse.down()
  await pressedAt(page, grip.x, grip.y)
  await page.mouse.move(grip.x + 18, grip.y, { steps: 5 })
  await page.locator('[data-dnd-dragging]').waitFor()
  await page.mouse.move(x, y, { steps: 16 })
  await page.locator('[data-lane="in_progress"][data-over="true"]').waitFor()
  await pressedAt(page, x, y)
  // Make both the lifted card and the arrow hit-testable for one read to check their paint order.
  assert.deepEqual(
    await page.evaluate(() => {
      const path = document.querySelector<SVGPathElement>('[data-smooth-cursor] path')!
      const card = document.querySelector<HTMLElement>('[data-dnd-dragging]')!
      const point = new DOMPoint(0, 9).matrixTransform(path.getScreenCTM()!)
      path.style.pointerEvents = 'all'
      card.style.setProperty('pointer-events', 'auto', 'important')
      const stack = document.elementsFromPoint(point.x, point.y)
      path.style.removeProperty('pointer-events')
      card.style.removeProperty('pointer-events')
      return [stack[0] === path, stack.includes(card)]
    }),
    [true, true],
  )
  await page.mouse.up()
  await lane.locator('[data-task="PTR-1"]').waitFor()
  await page.waitForFunction(async () => (await (await fetch('/api/tasks/PTR-1')).json()).status === 'in_progress')
})

test('native pointers stay available for touch, reduced motion, forced colors and window blur', async (t) => {
  const page = await browser.newPage({ viewport: { width: 1100, height: 820 }, reducedMotion: 'reduce' })
  t.after(() => page.close())
  await page.goto(origin + '/#PTR')
  const button = page.getByRole('button', { name: 'Thêm công việc', exact: true }).first()
  const { x, y } = await center(button)
  await page.mouse.move(x, y)
  await nativeAt(page, x, y)
  await page.emulateMedia({ reducedMotion: 'no-preference', forcedColors: 'active' })
  await page.mouse.move(x + 1, y)
  await nativeAt(page, x + 1, y)
  await page.emulateMedia({ forcedColors: 'none' })
  await page.mouse.move(x + 2, y)
  await tipAt(page, x + 2, y, 0.1)
  await page.evaluate(() => window.dispatchEvent(new Event('blur')))
  await nativeAt(page, x + 2, y)
  const mobile = await browser.newPage({ isMobile: true, hasTouch: true, viewport: { width: 390, height: 800 } })
  t.after(() => mobile.close())
  await mobile.goto(origin + '/#PTR')
  const add = mobile.getByRole('button', { name: 'Thêm công việc', exact: true }).first()
  await add.tap()
  await mobile.getByRole('dialog', { name: 'Thêm công việc' }).waitFor()
  await nativeAt(mobile, 40, 40)
})

test('stray "pointer left" events and replaced elements never bring the system cursor back while the mouse is on the page', async (t) => {
  const page = await browser.newPage({ viewport: { width: 1100, height: 820 } })
  t.after(() => page.close())
  await page.goto(origin + '/#PTR')
  const card = page.locator('[data-task="PTR-1"]')
  const { x, y } = await center(card)
  await page.mouse.move(x - 20, y)
  await page.mouse.move(x, y, { steps: 4 })
  await tipAt(page, x, y, 0.1)
  for (let round = 0; round < 3; round++) {
    // What some browsers send when the element under the pointer is replaced: a leave with no element to go to.
    await page.evaluate(() => {
      const under = document.querySelector('[data-task="PTR-1"]')!
      for (const type of ['pointerout', 'mouseout'] as const) {
        const init = { bubbles: true, relatedTarget: null, clientX: 1, clientY: 1 }
        under.dispatchEvent(
          type === 'pointerout'
            ? new PointerEvent(type, { ...init, pointerType: 'mouse' })
            : new MouseEvent(type, init),
        )
      }
      const title = under.querySelector('.task-title')!
      title.replaceWith(title.cloneNode(true))
    })
    await page.mouse.move(x + round + 1, y)
    assert.equal(await page.evaluate(() => document.documentElement.classList.contains('smooth-cursor-on')), true)
    await tipAt(page, x + round + 1, y, 0.1)
    assert.equal(
      await page.evaluate(({ x, y }) => getComputedStyle(document.elementFromPoint(x, y)!).cursor, {
        x: x + round + 1,
        y,
      }),
      'none',
    )
  }
})
