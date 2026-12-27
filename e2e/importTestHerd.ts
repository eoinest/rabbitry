import { fileURLToPath } from 'node:url'
import type { Page } from '@playwright/test'

export async function importTestHerd(page: Page) {
  const fixture = fileURLToPath(new URL('./fixtures/fern-lane.json', import.meta.url))
  await page.getByRole('link', { name: 'Import file' }).click()
  await page.locator('input[type=file]:enabled').setInputFiles(fixture)
  await page.getByRole('button', { name: 'Import', exact: true }).click()
  await page.waitForURL('**/rabbits')
  // The URL changes before the router has mounted the new register.
  await page.getByRole('navigation').locator('a[data-status="active"]').waitFor()
}
