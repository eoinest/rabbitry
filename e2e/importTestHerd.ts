import { fileURLToPath } from 'node:url'
import type { Page } from '@playwright/test'

export const rabbitPath =
  /^\/[a-f0-9]{32}\/[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/

export async function importTestHerd(page: Page) {
  const fixture = fileURLToPath(new URL('./fixtures/fern-lane.json', import.meta.url))
  await page.getByRole('link', { name: 'Import file' }).click()
  await page.locator('input[type=file]:enabled').setInputFiles(fixture)
  await page.getByRole('button', { name: 'Import', exact: true }).click()
  await page.waitForURL('**/rabbits')
  // The URL changes before the router has mounted the new register.
  await page.getByRole('navigation').locator('a[data-status="active"]').waitFor()
}
