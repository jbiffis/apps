import { test, expect } from '@playwright/test'
import { login } from './helpers.js'

// Create a tracker, log it, add a field, then check: the new field is loggable,
// the old entry isn't given a value for it, and removing a field keeps history.
test('add a field to an existing tracker; old entries are untouched', async ({ page }) => {
  const name = `Edit me ${Date.now()}`
  await login(page)
  await page.getByRole('button', { name: 'New', exact: true }).click()
  await page.getByPlaceholder('e.g. Vitamin D').fill(name)
  await page.getByRole('button', { name: '+ Add field' }).click()
  await page.getByRole('button', { name: /^Short text/ }).click()
  await page.getByRole('button', { name: 'Create tracker' }).click()

  const tile = page.getByRole('button', { name, exact: true })
  const today = page.getByRole('listitem').filter({ hasText: name })
  await tile.click()
  await page.locator('textarea').first().fill('first')
  await page.getByRole('button', { name: 'Save', exact: true }).click()
  await expect(today).toHaveCount(1)

  // Add a numeric, required field.
  await tile.click()
  await page.getByRole('button', { name: 'Edit tracker' }).click()
  await page.getByRole('button', { name: '+ Add field' }).click()
  await page.getByRole('dialog').getByRole('button', { name: /number$/i }).first().click()
  await page.locator('input[maxlength="40"]').last().fill('Amount')
  await page.getByRole('checkbox').last().check()
  await page.getByRole('button', { name: 'Save changes' }).click()

  // Back on the entry screen, with the new field ready to log.
  await expect(page.getByText('Amount')).toBeVisible()
  await page.getByRole('button', { name: 'Increase' }).click()
  await page.getByRole('button', { name: 'Save', exact: true }).click()
  await expect(today).toHaveCount(2)
  await expect(today.filter({ hasText: 'Amount:' })).toHaveCount(1)

  // Editing the old entry shows the field as not recorded and saves without it.
  await today.filter({ hasText: 'first' }).click({ delay: 900 })
  await page.getByRole('button', { name: 'Edit', exact: true }).click()
  await expect(page.getByText('Not recorded · Add')).toBeVisible()
  await page.locator('textarea').first().fill('second')
  await page.getByRole('button', { name: 'Update' }).click()
  await expect(today.filter({ hasText: 'second' })).toHaveCount(1)
  await expect(today.filter({ hasText: 'Amount:' })).toHaveCount(1)

  // Remove the text field: gone from the form, still on the past entry.
  await tile.click()
  await page.getByRole('button', { name: 'Edit tracker' }).click()
  await page.getByRole('button', { name: 'Remove field' }).first().click()
  await page.getByRole('button', { name: 'Save changes' }).click()
  await expect(page.getByText('Amount')).toBeVisible()
  await expect(page.getByText('Short text')).toHaveCount(0)
  await page.getByRole('button', { name: 'Back' }).click()
  await expect(today.filter({ hasText: 'second' })).toHaveCount(1)
})

test('Weight has no edit button', async ({ page }) => {
  await login(page)
  await page.goto('log/weight')
  await expect(page.getByRole('heading', { name: 'Weight' })).toBeVisible()
  await expect(page.getByText('Measurement')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Edit tracker' })).toHaveCount(0)
})
