import { test, expect } from '@playwright/test'
import { login } from './helpers.js'

test('edit an entry from History; time is kept and the list keeps its place', async ({ page }) => {
  await login(page)
  // Enough entries, on two pages, that the target needs "Load more" + scrolling.
  const stamp = `hist-${Date.now()}`
  await page.evaluate(async (stamp) => {
    const headers = { 'Content-Type': 'application/json', Authorization: `Bearer ${localStorage.getItem('tracker.token')}` }
    const base = Date.now() - 2 * 86400000
    for (let i = 0; i < 115; i++) {
      const r = await fetch('/tracker/api/logged-events', {
        method: 'POST', headers,
        body: JSON.stringify({ eventTypeSlug: 'water', occurredAt: new Date(base - i * 60000).toISOString(), note: `${stamp}-${i}.` }),
      })
      if (!r.ok) throw new Error(`seed failed: ${r.status}`)
    }
  }, stamp)

  await page.goto('history')
  await page.getByRole('button', { name: 'Load more' }).click()
  const row = page.getByRole('listitem').filter({ hasText: `${stamp}-110.` })
  await row.click()
  await page.getByRole('button', { name: 'Edit entry' }).click()

  // Opens on the entry's own time, not "Just now".
  const when = page.getByLabel('Date and time')
  const original = await when.inputValue()
  const age = Date.now() - new Date(original).getTime()
  expect(age).toBeGreaterThan(2 * 86400000)

  // Change only the note: back in History, same place, same time.
  await page.getByPlaceholder('Optional…').fill(`${stamp}-edited`)
  await page.getByRole('button', { name: 'Update' }).click()
  await expect(page).toHaveURL(/\/history$/)
  const edited = page.getByRole('listitem').filter({ hasText: `${stamp}-edited` })
  await expect(edited).toBeInViewport()
  await edited.click()
  await page.getByRole('button', { name: 'Edit entry' }).click()
  await expect(when).toHaveValue(original)

  // Move it to an hour ago: it re-sorts to above the untouched entries.
  await page.getByRole('button', { name: '1h ago' }).click()
  await page.getByRole('button', { name: 'Update' }).click()
  await expect(page.getByRole('listitem').filter({ hasText: stamp }).first()).toContainText(`${stamp}-edited`)
  await expect(edited).toHaveCount(1)
})
