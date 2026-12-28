import { test, expect } from '@playwright/test'
import { login } from './helpers.js'

// Requests that pass through the PWA's service worker can't be mocked.
test.use({ serviceWorkers: 'block' })

const call = (page, method, path, body) => page.evaluate(async ([method, path, body]) => {
  const r = await fetch(`/tracker/api${path}`, {
    method,
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${localStorage.getItem('tracker.token')}` },
    body: body && JSON.stringify(body),
  })
  if (!r.ok) throw new Error(`${method} ${path}: ${r.status}`)
  const text = await r.text()
  return text ? JSON.parse(text) : null
}, [method, path, body])

// A leftover prescription would hide the Medication card for other tests.
async function clearPrescriptions(page) {
  for (const p of await call(page, 'GET', '/prescriptions')) await call(page, 'DELETE', `/prescriptions/${p.id}`)
}

const newMedication = (page, name) =>
  call(page, 'POST', '/event-types', { name, parentSlug: 'medication', icon: 'Pill', properties: [] })

test.beforeEach(async ({ page }) => {
  await login(page)
  await clearPrescriptions(page)
})
test.afterEach(async ({ page }) => clearPrescriptions(page))

test('add a prescription, log a dose from its Home card, see the next window', async ({ page }) => {
  const name = `Med ${Date.now()}`
  await newMedication(page, name)
  await page.goto('./')
  await expect(page.locator('.qcard').filter({ hasText: 'Medication' })).toBeVisible()

  await page.goto('me')
  await page.getByRole('button', { name: /^Prescriptions/ }).click()
  await page.getByRole('button', { name: 'Add' }).click()
  await page.getByRole('button', { name: 'Save prescription' }).click()
  await expect(page.getByRole('alert')).toHaveText('Choose a medication.')
  await page.getByLabel('Medication').selectOption({ label: name })
  await page.getByLabel('Take', { exact: true }).fill('2')
  await page.getByLabel('Hours between doses').fill('4')
  await page.getByLabel('Up to (optional)').last().fill('6')
  await page.getByLabel(/^Max in 24 hours/).fill('4')
  await page.getByLabel('Prescribed by').fill('Dr. Test')
  await page.getByRole('button', { name: 'Save prescription' }).click()
  await expect(page.getByRole('listitem').filter({ hasText: name })).toContainText('Dr. Test')

  await page.goto('./')
  const card = page.getByRole('button', { name: `Log ${name}` })
  await expect(card).toContainText('Log first dose')
  await expect(page.locator('.qcard').filter({ hasText: 'Medication' })).toHaveCount(0)

  // The tracker had no dose field: one was added, pre-filled from the prescription.
  await card.click()
  await expect(page.getByRole('note')).toContainText('2 tablets every 4–6 hours, max 4 per day')
  await page.getByRole('button', { name: 'Save', exact: true }).click()
  await expect(card).toContainText(/(4h|3h 5\dm)/)
  await expect(card).toContainText(/Next \d+:\d\d [AP]M – \d+:\d\d [AP]M/)

  // A second dose is early: warned, not blocked, and reaches the daily max.
  await card.click()
  await expect(page.getByRole('note')).toContainText('Label allows the next dose at')
  await expect(page.getByRole('note')).toContainText('2 of 4 tablets in 24h')
  await page.getByRole('button', { name: 'Save', exact: true }).click()
  await expect(card).toContainText('Max reached')

  // Undo puts the window back.
  await page.getByRole('button', { name: 'Undo' }).click()
  await expect(card).not.toContainText('Max reached')
  await expect(card).toContainText('Next')
})

test('hero cards stay on one line and scroll sideways', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  for (const slug of ['tylenol', 'claritin', 'reactine']) {
    await call(page, 'POST', '/prescriptions', {
      eventTypeSlug: slug, doseMin: 1, doseMax: 1, doseUnit: 'tablet', timesPerDay: 1, startDate: '2026-01-01',
    })
  }
  await page.goto('./')
  const cards = page.getByRole('region', { name: 'Highlights' }).getByRole('button')
  await expect(cards).toHaveCount(5)
  const boxes = await cards.evaluateAll((els) => els.map((e) => e.getBoundingClientRect().toJSON()))
  expect(new Set(boxes.map((b) => b.top)).size).toBe(1)
  expect(new Set(boxes.map((b) => Math.round(b.width))).size).toBe(1)
  expect(boxes[2].right).toBeLessThanOrEqual(390) // three fit
  await expect(cards.last()).not.toBeInViewport()
  await cards.last().scrollIntoViewIfNeeded()
  await expect(cards.last()).toBeInViewport({ ratio: 1 })
  // The page itself must not scroll sideways.
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390)
})

test('fill in from label text, then confirm and edit', async ({ page }) => {
  const name = `Med ${Date.now()}`
  await newMedication(page, name)
  let sent
  await page.route('**/api/prescriptions/parse', async (route) => {
    if (route.request().method() === 'GET') return route.fulfill({ json: { available: true } })
    sent = route.request().postDataJSON()
    return route.fulfill({ json: {
      doseMin: 1, doseMax: 1, doseUnit: 'capsule', intervalMinMinutes: null, intervalMaxMinutes: null,
      timesPerDay: 3, asNeeded: null, maxPerDay: null, durationDays: 10, instructions: 'with food',
      notes: ['The label mentions a refill.'],
    } })
  })
  await page.goto('prescriptions/new')
  await page.getByLabel('Medication').selectOption({ label: name })
  await page.getByLabel('Hours between doses').fill('99') // stale value must not survive the fill
  await page.getByLabel('Dosing instructions').fill('1 capsule 3x daily with food for 10 days')
  await page.getByRole('button', { name: 'Fill in the fields' }).click()
  await expect(page.getByRole('status')).toContainText('The label mentions a refill.')
  expect(sent).toEqual({ text: '1 capsule 3x daily with food for 10 days' })
  await expect(page.getByLabel('Times per day', { exact: true })).toHaveValue('3')
  await expect(page.getByLabel('End (optional)')).not.toHaveValue('')
  await page.getByRole('button', { name: 'Save prescription' }).click()

  const row = page.getByRole('listitem').filter({ hasText: name })
  await expect(row).toContainText('1 capsule 3 times a day')
  await row.click()
  await expect(page.getByLabel('Other instructions (optional)')).toHaveValue('with food')
  await page.getByRole('button', { name: 'Delete prescription' }).click()
  await page.getByRole('button', { name: /^Tap again to delete/ }).click()
  await expect(row).toHaveCount(0)
})

test('without an API key the text helper is hidden', async ({ page }) => {
  await page.route('**/api/prescriptions/parse', (route) => route.fulfill({ json: { available: false } }))
  await page.goto('prescriptions/new')
  await expect(page.getByRole('heading', { name: 'Dosing' })).toBeVisible()
  await expect(page.getByText('Fill in from the label')).toHaveCount(0)
})
