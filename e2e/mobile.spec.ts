import { test, expect } from '@playwright/test'
test.use({ viewport: { width: 375, height: 780 } })
test('navigation fits a phone with sign-in enabled', async ({ page }) => {
  await page.route('**/api/session', (route) =>
    route.fulfill({ json: { configured: true, user: null } }),
  )
  await page.goto(process.env.RABBITRY_URL || 'http://localhost:5173')
  const fits = async () =>
    expect(await page.locator('body').evaluate((b) => b.scrollWidth)).toBeLessThanOrEqual(375)
  await fits()
  await page.getByText('Add rabbit').click()
  await page.getByLabel('Name', { exact: true }).fill('Fern')
  await page.getByText('Save', { exact: true }).click()
  await page.getByRole('heading', { name: 'Fern' }).waitFor()
  await fits()
  await page.getByRole('navigation').getByText('Litters').click()
  await page.getByText('Add litter').click()
  await fits()
})
