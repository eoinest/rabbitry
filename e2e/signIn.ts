import { expect, test, type Page } from '@playwright/test'

export async function signIn(page: Page) {
  test.skip(!!process.env.RABBITRY_URL, 'Uses the isolated test login')
  await page.goto('/api/login')
  await expect(page.getByRole('button', { name: 'Sign out' })).toBeEnabled()
}
