import { test, expect } from '@playwright/test'
import { login } from './helpers.js'

test('Today: tap an entry to edit or delete it, with undo', async ({ page }) => {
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
  await edited.click()
  await detail.getByRole('button', { name: 'Delete' }).click()
  await expect(edited).toHaveCount(0)
  await page.getByRole('button', { name: 'Undo' }).click()
  await expect(edited).toHaveCount(1)

  // Same panel in History.
  await page.goto('history')
  await edited.click()
  await detail.getByRole('button', { name: 'Delete' }).click()
  await expect(edited).toHaveCount(0)
  await page.getByRole('button', { name: 'Undo' }).click()
  await expect(edited).toHaveCount(1)
  await edited.click()
  await detail.getByRole('button', { name: 'Delete' }).click()
  await expect(edited).toHaveCount(0)
  await page.reload()
  await expect(page.getByRole('heading', { name: 'History' })).toBeVisible()
  await expect(page.getByText('Loading…')).toHaveCount(0)
  await expect(edited).toHaveCount(0)
})

test('tracker layout: Edit button hides and restores a tile', async ({ page }) => {
  await login(page)
  await page.getByRole('button', { name: 'Edit tracker layout' }).click()
  await page.getByRole('button', { name: 'Hide Journal' }).click()
  await page.getByRole('button', { name: 'Restore Journal' }).click()
  await expect(page.getByRole('button', { name: 'Hide Journal' })).toBeVisible()
  await page.getByRole('button', { name: 'Done' }).click()
  await expect(page.getByRole('button', { name: 'Journal', exact: true })).toBeVisible()
})
