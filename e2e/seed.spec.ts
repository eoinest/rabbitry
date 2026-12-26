import { expect, test } from '@playwright/test'

const base = process.env.RABBITRY_SEED_URL
test('seeded development persists edits and confirms reset without using the API', async ({
  page,
}) => {
  test.skip(!base, 'Set RABBITRY_SEED_URL to the running pnpm dev:seed server.')
  const requests: string[] = []
  page.on('request', (request) => {
    if (new URL(request.url()).pathname.startsWith('/api/')) requests.push(request.url())
  })
  await page.goto(base!)
  const poppy = page.getByRole('link', { name: /Poppy/ })
  const renamed = page.getByRole('link', { name: /Buttercup/ })
  await poppy.click()
  await page.getByText('Edit', { exact: true }).click()
  await page.getByLabel('Name', { exact: true }).fill('Buttercup')
  await page.getByText('Save', { exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Buttercup' })).toBeVisible()
  await page.reload()
  await expect(page.getByRole('heading', { name: 'Buttercup' })).toBeVisible()
  await page.getByRole('main').getByRole('link', { name: 'Rabbits', exact: true }).click()
  await expect(renamed).toBeVisible()

  page.once('dialog', (dialog) => dialog.dismiss())
  await page.goto(new URL('/?reset', base).href)
  await expect(renamed).toBeVisible()
  page.once('dialog', (dialog) => dialog.accept())
  await page.goto(new URL('/?reset', base).href)
  await expect(poppy).toBeVisible()
  await expect(renamed).toHaveCount(0)
  await expect(page).toHaveURL(new URL('/', base).href)
  expect(requests).toEqual([])
})
