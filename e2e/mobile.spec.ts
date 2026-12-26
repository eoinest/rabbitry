import { test, expect } from '@playwright/test'
import { readFileSync } from 'node:fs'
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

test('the account photo fits beside sign out and falls back to an initial', async ({ page }) => {
  const user = {
    name: 'Sam',
    email: 'sam@example.org',
    picture: 'https://lh3.googleusercontent.com/a/sam',
  }
  const { data } = JSON.parse(
    readFileSync(new URL('./fixtures/fern-lane.json', import.meta.url), 'utf8'),
  )
  await page.route('**/api/session', (route) => route.fulfill({ json: { configured: true, user } }))
  await page.route('**/api/herd', (route) =>
    route.fulfill({ json: { version: 1, data, email: user.email } }),
  )
  await page.route(user.picture, (route) => route.fulfill({ path: 'apps/web/public/rabbit.svg' }))
  await page.goto(process.env.RABBITRY_URL || 'http://localhost:5173')
  const avatar = page.getByRole('img', { name: user.name })
  const photo = avatar.locator('img')
  await expect(photo).toHaveAttribute('src', user.picture)
  await expect
    .poll(() => photo.evaluate((img: HTMLImageElement) => img.naturalWidth))
    .toBeGreaterThan(0)
  await expect(page.getByRole('button', { name: 'Sign out' })).toBeInViewport({ ratio: 1 })
  expect(await page.locator('body').evaluate((b) => b.scrollWidth)).toBeLessThanOrEqual(375)

  await page.route(user.picture, (route) => route.abort())
  await page.reload()
  await expect(avatar).toHaveText('S')
})
