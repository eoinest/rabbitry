import { expect, test } from '@playwright/test'
import { signIn } from './signIn'
import { importTestHerd } from './importTestHerd'

test('select a breed or enter a custom name', async ({ page }) => {
  await signIn(page)
  await expect(page.getByRole('button', { name: 'Import file' })).toBeEnabled()
  await page.getByText('Add rabbit').click()
  await page.getByLabel('Name', { exact: true }).fill('Iris')
  const select = page.getByRole('combobox', { name: 'Breed', exact: true })
  const custom = page.getByLabel('Custom breed')
  await expect(select.locator('option')).toHaveText([
    '',
    'German',
    'Giant',
    'French',
    'English',
    'Satin',
    'New Zealand',
    'Custom',
  ])
  await expect(select).toHaveValue('')
  await select.selectOption('New Zealand')
  await expect(custom).toHaveCount(0)
  await select.selectOption('Custom')
  await custom.fill('German')
  await custom.pressSequentially(' Hybrid')
  await page.getByText('Save', { exact: true }).click()
  await page.getByText('Edit', { exact: true }).click()
  await expect(custom).toHaveValue('German Hybrid')
  await select.selectOption('')
  await expect(custom).toHaveCount(0)
})

test('keep the full imported breed label on unrelated edits', async ({ page }) => {
  await signIn(page)
  await importTestHerd(page)
  await page.getByRole('link', { name: /Poppy/ }).click()
  await page.getByText('Edit', { exact: true }).click()
  await expect(page.getByRole('combobox', { name: 'Breed', exact: true })).toHaveValue('German')
  await page.getByLabel('Name', { exact: true }).fill('Poppy II')
  await page.getByText('Save', { exact: true }).click()
  await expect(page.getByText(/German Angora/).first()).toBeVisible()
})
