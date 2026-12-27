import { test, expect } from '@playwright/test'
import { login } from './helpers.js'

test('Today: tap opens the detail sheet, long-press still opens the menu', async ({ page }) => {
  await login(page)
  const note = `home-${Date.now()}`
  await page.evaluate(async (note) => {
    const r = await fetch('/tracker/api/logged-events', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${localStorage.getItem('tracker.token')}` },
      body: JSON.stringify({ eventTypeSlug: 'water', note }),
    })
    if (!r.ok) throw new Error(`seed failed: ${r.status}`)
  }, note)
  await page.goto('./')

  const row = page.getByRole('listitem').filter({ hasText: note })
  const detail = page.getByRole('dialog', { name: 'Entry detail' })
  await row.click()
  await expect(detail).toContainText(note)
  await detail.getByRole('button', { name: 'Edit entry' }).click()
  await page.getByPlaceholder('Optional…').fill(`${note}-edited`)
  await page.getByRole('button', { name: 'Update' }).click()

  // Back on Home with the change showing.
  await expect(page.getByRole('heading', { name: 'All trackers' })).toBeVisible()
  const edited = page.getByRole('listitem').filter({ hasText: `${note}-edited` })
  await edited.click({ delay: 900 })
  await expect(detail).toHaveCount(0)
  await page.getByRole('button', { name: 'Delete', exact: true }).click()
  await expect(edited).toHaveCount(0)
})
