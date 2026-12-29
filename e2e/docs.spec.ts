import { expect, test } from '@playwright/test'
import { signIn } from './signIn'

test('guides are public, rendered as HTML, and linked under /docs', async ({ request }) => {
  const index = await request.get('/docs')
  expect(index.ok()).toBe(true)
  const html = await index.text()
  expect(html).toContain('Add a rabbit')
  expect(html).not.toContain('href="/_next/')
  expect(html).not.toContain('src="/_next/')
  const guide = await request.get('/docs/add-rabbit')
  expect(await guide.text()).toContain('Enter a name or tattoo')
  expect((await request.get('/docs/unknown-guide')).status()).toBe(404)
})

test.use({ hasTouch: true, viewport: { width: 360, height: 740 } })

test('open, search, and leave the guides on a phone', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('link', { name: 'Docs', exact: true }).tap()
  await expect(page).toHaveURL(/\/docs$/)
  await page.getByRole('link', { name: 'Add a rabbit' }).tap()
  await expect(page).toHaveURL(/\/docs\/add-rabbit$/)
  await page.reload()
  await expect(page.getByRole('heading', { name: 'Add a rabbit' })).toBeVisible()
  await page.getByRole('button', { name: 'Open Search' }).tap()
  await page.getByRole('combobox').fill('pedigree')
  await page
    .getByRole('option', { name: /Download a pedigree/i })
    .first()
    .tap()
  await expect(page).toHaveURL(/\/docs\/pedigree/)
  await page.getByRole('link', { name: 'All guides' }).tap()
  await expect(page.getByRole('heading', { name: 'Guides' })).toBeVisible()
  await page.getByRole('link', { name: 'Open app' }).tap()
  await expect(page.getByRole('link', { name: 'Sign in with Google' })).toBeVisible()
})

test('opening docs from the account menu keeps an edit in place', async ({ page }) => {
  await page.setViewportSize({ width: 1024, height: 768 })
  await signIn(page)
  await page.getByRole('link', { name: 'Add rabbit' }).tap()
  const name = page.getByLabel('Name', { exact: true })
  await name.fill('Clover')
  await page.getByRole('button', { name: 'Account' }).click()
  const opened = page.waitForEvent('popup')
  await page.getByRole('link', { name: 'Docs', exact: true }).click()
  const docs = await opened
  await expect(docs.getByRole('heading', { name: 'Guides' })).toBeVisible()
  await docs.close()
  await expect(name).toHaveValue('Clover')
})
