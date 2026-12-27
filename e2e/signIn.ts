import { expect, test, type Page } from '@playwright/test'

export async function signIn(page: Page) {
  test.skip(!!process.env.RABBITRY_URL, 'Uses the isolated test login')
  await page.goto('/api/login')
  await waitForAccount(page)
}

// The server renders the record before the client can handle interactions.
export async function waitForAccount(page: Page) {
  await expect(page.getByRole('button', { name: 'Account' })).toHaveAttribute(
    'aria-expanded',
    'false',
  )
}
