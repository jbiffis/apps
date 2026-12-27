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
  await expect(card).toContainText('2 tablets every 4–6 hours, max 4 per day')
  await expect(card).toContainText('Ready for first dose')
  await expect(page.locator('.qcard').filter({ hasText: 'Medication' })).toHaveCount(0)

  // The tracker had no dose field: one was added, pre-filled from the prescription.
  await card.click()
  await expect(page.getByRole('note')).toContainText('No doses logged yet')
  await page.getByRole('button', { name: 'Save', exact: true }).click()
  await expect(card).toContainText(/in (4h|3h 5\dm)/)
  await expect(card).toContainText(/Next dose \d+:\d\d [AP]M.* – \d+:\d\d [AP]M/)
  await expect(card).toContainText('(2 tablets) · 2 of 4 in 24h')

  // A second dose is early: warned, not blocked, and reaches the daily max.
  await card.click()
  await expect(page.getByRole('note')).toContainText('Label allows the next dose at')
  await page.getByRole('button', { name: 'Save', exact: true }).click()
  await expect(card).toContainText('Daily max of 4 tablets reached')

  // Undo puts the window back.
  await page.getByRole('button', { name: 'Undo' }).click()
  await expect(card).toContainText('2 of 4 in 24h')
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
