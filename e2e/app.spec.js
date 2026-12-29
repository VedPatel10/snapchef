import AxeBuilder from '@axe-core/playwright'
import { expect, test } from '@playwright/test'

const DEMO = 'http://localhost:3101'
const LIVE = 'http://localhost:3102'

async function expectAccessible(page) {
  const { violations } = await new AxeBuilder({ page }).analyze()
  expect(violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target).join(' ')}`)).toEqual([])
}

test('uploads a photo and gets AI recipes', async ({ page }) => {
  // the real share menu belongs to the system
  await page.addInitScript(() => {
    navigator.share = async (data) => {
      window.shared = data
    }
  })
  // the fake AI is a backup one, and those cannot point at food
  await page.route('**/boxes', (route) =>
    route.fulfill({ json: { boxes: { egg: [0.1, 0.1, 0.5, 0.5] } } }),
  )
  await page.goto(LIVE)
  await page.getByLabel('Choose a photo').setInputFiles({
    // not a bundled sample, those skip the AI
    name: 'fridge.png',
    mimeType: 'image/png',
    buffer: await page.screenshot(),
  })
  await expect(page.getByRole('listitem').filter({ hasText: 'tomato' })).toBeVisible()
  await expectAccessible(page)
  await expect(page.locator('app-crop')).toHaveCount(1)
  await page.getByRole('button', { name: 'ground beef' }).click()
  await expect(page.getByRole('listitem').filter({ hasText: 'ground beef' })).toBeVisible()

  await page.getByRole('button', { name: 'Rename ground beef' }).click()
  await expect(page.getByLabel('New name for ground beef')).toBeFocused()
  await expectAccessible(page)
  await page.keyboard.type('lamb')
  await page.keyboard.press('Escape')
  await expect(page.getByRole('button', { name: 'Rename ground beef' })).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(page.getByLabel('New name for ground beef')).toBeFocused()
  await page.keyboard.type('Ground lamb')
  await page.keyboard.press('Enter')
  await expect(page.getByRole('button', { name: 'Rename ground lamb' })).toBeFocused()

  let finish
  await page.route('**/api/recipes', async (route) => {
    await new Promise((done) => (finish = done))
    await route.continue()
  })
  await page.getByRole('button', { name: 'Find recipes' }).click()
  await expect(page.getByText('Writing your recipes...')).toBeInViewport()
  await expect(page.getByText('1s, usually about 12s')).toBeVisible()
  await expectAccessible(page)
  finish()
  await expect(page.getByRole('heading', { name: 'Test kitchen eggs' })).toBeVisible()
  await expect(page.getByText('Writing your recipes...')).toHaveCount(0)
  await page.unroute('**/api/recipes')
  await expect(page.getByText('Written by AI')).toBeVisible()

  await page.context().grantPermissions(['clipboard-read', 'clipboard-write'])
  await page.getByRole('button', { name: 'Copy Test kitchen eggs' }).click()
  await expect(page.getByText('Copied')).toBeVisible()
  const copied = await page.evaluate(() => navigator.clipboard.readText())
  expect(copied).toContain('Test kitchen eggs\n12 minutes\n\n- egg\n- tomato')
  expect(copied).toContain('1. Cook for 1 second.')

  await page.getByRole('button', { name: 'Share Test kitchen eggs' }).click()
  await page.waitForFunction(() => window.shared)
  const link = await page.evaluate(() => window.shared.url)

  // cook mode
  await page.getByRole('button', { name: 'Start cooking' }).click()
  await expect(page.getByText('Get these out: egg, tomato.')).toBeVisible()
  await page.getByRole('button', { name: 'Next' }).click()
  await page.getByRole('button', { name: 'Start 1 sec timer' }).click()
  await expect(page.getByText('1 sec is up')).toBeVisible()
  await expectAccessible(page)
  await page.keyboard.press('ArrowRight')
  await expect(page.locator('[aria-current=step]')).toHaveText(/^\s*2\.\s*Eat\.\s*$/)
  await page.getByRole('button', { name: 'Eat', exact: true }).click()
  await expect(page.getByRole('dialog')).toHaveCount(0)

  await page.getByRole('button', { name: /^Throw away/ }).click()
  await expect(page.getByRole('heading', { name: 'Second try eggs' })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Test kitchen eggs' })).toHaveCount(0)

  // a friend opens the link
  const friend = await page.context().newPage()
  await friend.goto(link)
  await expect(friend.getByRole('heading', { name: 'Test kitchen eggs' })).toBeVisible()
  await expectAccessible(friend)
  await friend.getByRole('button', { name: 'What can you cook?' }).click()
  await expect(friend.getByText('Choose a photo')).toBeVisible()
  await friend.goto(link.slice(0, -20))
  await expect(friend.getByText('Choose a photo')).toBeVisible()
})

test('accepts a photo dropped anywhere, also over an open order', async ({ page }) => {
  await page.goto(LIVE)
  const png = (await page.screenshot()).toString('base64')
  const drop = (selector, name, type) =>
    page.locator(selector).evaluate(
      (el, { png, name, type }) => {
        const dataTransfer = new DataTransfer()
        const bytes = Uint8Array.from(atob(png), (c) => c.charCodeAt(0))
        dataTransfer.items.add(new File([bytes], name, { type }))
        for (const event of ['dragover', 'drop']) {
          el.dispatchEvent(new DragEvent(event, { bubbles: true, cancelable: true, dataTransfer }))
        }
      },
      { png, name, type },
    )
  const tomato = page.getByRole('listitem').filter({ hasText: 'tomato' })

  await drop('header', 'fridge.png', 'image/png')
  await expect(tomato).toBeVisible()

  // a wrong file does not throw away the order
  await drop('main', 'notes.pdf', 'application/pdf')
  await expect(page.getByRole('alert')).toContainText('Choose a JPEG')
  await expect(tomato).toBeVisible()

  await page.getByRole('button', { name: 'Cross out tomato' }).click()
  await drop('main', 'fridge.png', 'image/png')
  await expect(page.getByRole('button', { name: 'Cross out tomato', pressed: false })).toBeVisible()
})

test('demo mode works from sample to steps', async ({ page }) => {
  await page.goto(DEMO)
  await expect(page.getByText('Demo: sample photos')).toBeVisible()
  await expectAccessible(page)
  await page.getByRole('button', { name: 'Breakfast bits' }).click()
  await page.getByRole('button', { name: 'Cross out ham' }).click()
  await page.getByLabel("Add anything that's missing").fill('bread, spinach')
  await page.getByRole('button', { name: 'Add', exact: true }).click()
  await page.getByRole('button', { name: 'Find recipes' }).click()
  await expect(page.getByRole('heading', { name: 'Avocado egg toast' })).toBeVisible()
  await expect(page.getByText('Boil the eggs for 10 minutes')).toBeVisible()
  await expectAccessible(page)
})

test('fits a phone screen without sideways scrolling', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 })
  await page.goto(DEMO)
  const overflow = () => page.evaluate(() => document.documentElement.scrollWidth - innerWidth)
  await expect(page.getByRole('button', { name: 'Salmon night' })).toBeVisible()
  expect(await overflow()).toBe(0)
  await page.getByRole('button', { name: 'Salmon night' }).click()
  await page.getByRole('button', { name: 'Rename salmon' }).click()
  const box = await page.getByLabel('New name for salmon').boundingBox()
  expect(box.width).toBeGreaterThan(150)
  await page.keyboard.press('Escape')
  await page.getByRole('button', { name: 'Find recipes' }).click()
  await expect(page.getByRole('heading', { name: 'What you can make' })).toBeVisible()
  // names first, tap to open
  const recipe = page.getByRole('article').first()
  await expect(recipe.getByRole('heading')).toBeVisible()
  await expect(recipe.locator('ol')).toBeHidden()
  await recipe.getByRole('heading').click()
  await expect(recipe.locator('ol')).toBeVisible()
  await expectAccessible(page)
  expect(await overflow()).toBe(0)
})

test('counts a person once', async ({ page }) => {
  // automated browsers and localhost are not counted
  await page.addInitScript(() => Object.defineProperty(navigator, 'webdriver', { value: false }))
  const site = DEMO.replace('localhost', '127.0.0.1')
  const totals = async () => (await page.request.get(`${site}/api/count`)).json()
  const before = await totals()
  for (let visit = 0; visit < 2; visit++) {
    await page.goto(site)
    await page.getByRole('button', { name: 'Breakfast bits' }).click()
    await page.getByRole('button', { name: 'Find recipes' }).click()
    await expect.poll(async () => (await totals()).recipes).toBe(before.recipes + visit + 1)
  }
  const { visitors, cooks } = await totals()
  expect([visitors, cooks]).toEqual([before.visitors + 1, before.cooks + 1])
})
