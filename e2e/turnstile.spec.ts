import { randomUUID } from 'node:crypto'
import { expect, test } from '@playwright/test'
import { mockWidget, signIn, waitForAccount, widgetScript } from './signIn'

test('direct sign-in requires verification, retries safely and preserves the destination', async ({
  page,
}) => {
  test.skip(!!process.env.RABBITRY_URL, 'Uses the isolated test login')
  await page.setViewportSize({ width: 320, height: 640 })
  const target = '/rabbits?q=Fern&filter=active'
  const url = '/api/login?' + new URLSearchParams({ returnTo: target })
  await page.route(widgetScript, (route) => route.abort(), { times: 1 })
  const response = await page.goto(url)
  expect(response?.status()).toBe(200)
  expect(response?.headers()['cache-control']).toContain('no-store')
  await expect(page.getByRole('alert')).toContainText('Verification failed')
  expect((await page.request.get('/api/herd')).status()).toBe(401)
  expect(await page.context().cookies()).toEqual([])
  await page.route(
    widgetScript,
    (route) =>
      route.fulfill({
        contentType: 'application/javascript',
        body: "verified('rejected-token')",
      }),
    { times: 1 },
  )
  const failure = page.waitForResponse((res) => res.request().method() === 'POST')
  await page.getByRole('link', { name: 'Try again' }).click()
  expect((await failure).status()).toBe(403)
  await expect(page.getByRole('alert')).toContainText('Verification failed')
  expect(await page.context().cookies()).toEqual([])
  await mockWidget(page)
  const post = page.waitForRequest((req) => req.method() === 'POST')
  await page.getByRole('link', { name: 'Try again' }).click()
  await waitForAccount(page)
  expect((await post).postData()).toBe('cf-turnstile-response=isolated-token')
  expect((await post).url()).not.toContain('isolated-token')
  await expect(page).toHaveURL(target)
})

test('switching accounts from a private link verifies again and keeps the session on failure', async ({
  page,
}) => {
  const owner = { 'x-test-account': randomUUID() }
  await page.setExtraHTTPHeaders(owner)
  await signIn(page)
  await page.getByRole('link', { name: 'Add rabbit' }).click()
  await page.getByLabel('Name', { exact: true }).fill('Hazel')
  await page.getByRole('button', { name: 'Save' }).click()
  await expect(page.getByRole('heading', { name: 'Hazel' })).toBeVisible()
  const record = page.url()
  await page.setExtraHTTPHeaders({ 'x-test-account': randomUUID() })
  await signIn(page)
  const session = await page.context().cookies()
  await page.goto(record)
  await expect(page.getByText('Hazel')).toHaveCount(0)
  await page.route(widgetScript, (route) => route.abort(), { times: 1 })
  await page.getByRole('link', { name: 'Sign in with another account' }).click()
  await expect(page.getByRole('alert')).toContainText('Verification failed')
  expect(await page.context().cookies()).toEqual(session)
  await page.setExtraHTTPHeaders(owner)
  await page.getByRole('link', { name: 'Try again' }).click()
  await expect(page).toHaveURL(record)
  await expect(page.getByRole('heading', { name: 'Hazel' })).toBeVisible()
})
