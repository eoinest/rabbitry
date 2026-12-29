import { randomUUID } from 'node:crypto'
import { expect, test } from '@playwright/test'
import { mockWidget, signIn, waitForAccount } from './signIn'
import { importTestHerd } from './importTestHerd'

const admin = 'http://admin.localhost:5197'

test.skip(!!process.env.RABBITRY_URL, 'Uses the isolated test login')

test('admin sign-in rejects other Google identities and ordinary sessions', async ({ page }) => {
  await signIn(page)
  await page.goto(admin)
  await expect(page.getByRole('link', { name: 'Sign in with Google' })).toBeVisible()
  const denied = page.waitForResponse((response) =>
    response.url().startsWith(admin + '/api/callback'),
  )
  await page.getByRole('link', { name: 'Sign in with Google' }).click()
  expect((await denied).status()).toBe(403)
  await expect(page.getByText(/Access denied/)).toBeVisible()
  await page.goto(admin)
  await expect(page.getByRole('heading', { name: /Accounts/ })).toHaveCount(0)
  await page.goto('/')
  await waitForAccount(page)
})

test('admin can search, visit a signed-out herd, save, and exit on touch', async ({
  page,
  browser,
}) => {
  const owner = randomUUID()
  const email = owner.slice(0, 12) + '@example.org'
  await page.setExtraHTTPHeaders({ 'x-test-account': owner, 'x-test-email': email })
  await signIn(page)
  await importTestHerd(page)
  await page.getByRole('button', { name: 'Account' }).click()
  await page.getByRole('button', { name: 'Sign out' }).click()
  await expect(page.getByRole('link', { name: 'Sign in with Google' })).toBeVisible()

  const operator = await browser.newPage({
    hasTouch: true,
    viewport: { width: 375, height: 800 },
    extraHTTPHeaders: { 'x-test-account': 'operator' },
  })
  await mockWidget(operator)
  await operator.goto(admin + '/api/login', { waitUntil: 'commit' })
  await expect(operator.getByRole('heading', { name: /Accounts/ })).toBeVisible()
  const response = await operator.reload()
  expect(response?.headers()['cache-control']).toContain('no-store')
  expect(await response?.text()).toContain('operator@example.org')
  const search = operator.getByRole('searchbox')
  await expect(operator.getByRole('button', { name: 'Search' })).toBeEnabled()
  await search.fill(email)
  await operator.getByRole('button', { name: 'Search' }).tap()
  await expect(operator.getByRole('listitem')).toHaveCount(1)
  expect(operator.url()).toBe(admin + '/')
  await operator.getByRole('button', { name: 'Open ' + email }).tap()
  const switching = operator.waitForRequest(
    (req) => req.method() === 'POST' && req.url().includes('/_serverFn/'),
  )
  await operator.getByRole('button', { name: 'Open account' }).tap()
  const mutation = await switching
  await expect(operator.getByRole('complementary')).toContainText(email)
  await expect(operator.getByRole('button', { name: 'Exit account' })).toBeEnabled()
  await operator.getByRole('link', { name: /Poppy/ }).tap()
  await operator.getByRole('link', { name: 'Edit' }).tap()
  await operator.getByLabel('Name', { exact: true }).fill('Poppy updated')
  await operator.getByRole('button', { name: 'Save' }).tap()
  await expect(operator.getByRole('heading', { name: 'Poppy updated' })).toBeVisible()
  const html = await operator.reload()
  expect(await html?.text()).toContain('Poppy updated')
  await operator.getByRole('button', { name: 'Exit account' }).tap()
  await expect(operator.getByRole('heading', { name: /Accounts/ })).toBeVisible()
  expect(await operator.locator('body').innerText()).not.toContain('Poppy updated')
  await operator.getByRole('button', { name: 'Sign out' }).tap()
  await expect(operator.getByRole('link', { name: 'Sign in with Google' })).toBeVisible()
  await operator.close()

  await signIn(page)
  await expect(page.getByRole('link', { name: /Poppy updated/ })).toBeVisible()
  const replay = await page.request.post(new URL(mutation.url()).pathname, {
    headers: {
      origin: new URL(page.url()).origin,
      'content-type': mutation.headers()['content-type'],
      'x-tsr-serverfn': 'true',
    },
    data: mutation.postDataBuffer()!,
  })
  expect(replay.headers()['set-cookie']).toBeUndefined()
  expect(await replay.text()).not.toContain('operator@example.org')
  expect((await (await page.request.get('/api/session')).json()).user.email).toBe(email)
})
