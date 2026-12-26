import { randomUUID } from 'node:crypto'
import { expect, test } from '@playwright/test'
import { signIn, waitForAccount } from './signIn'
import { importTestHerd } from './importTestHerd'

test('URLs retain search, filters, records, and browser history', async ({ page }) => {
  await signIn(page)
  await importTestHerd(page)
  const search = page.getByLabel('Search records')
  await page.getByRole('button', { name: 'Active', exact: true }).click()
  await expect(page).toHaveURL(/filter=active/)
  await search.fill('FL05')
  await expect(page).toHaveURL(/q=FL05/)
  await page.getByRole('link', { name: /Poppy/ }).click()
  await expect(page).toHaveURL(/\/[a-f0-9]{32}\/5\?/)
  const record = new URL(page.url())
  expect(record.searchParams.get('q')).toBe('FL05')
  expect(record.searchParams.get('filter')).toBe('active')
  await page.getByRole('link', { name: 'Edit' }).click()
  await expect(page).toHaveURL(
    record.origin + record.pathname.replace(/\/5$/, '/rabbits/5/edit') + record.search,
  )
  await expect(page.getByLabel('Name', { exact: true })).toHaveValue('Poppy')
  await page.reload()
  await expect(page.getByLabel('Name', { exact: true })).toHaveValue('Poppy')
  await waitForAccount(page)
  await page.getByRole('button', { name: 'Cancel' }).click()
  await expect(page).toHaveURL(record.href)
  await page.getByRole('link', { name: 'Rabbits', exact: true }).last().click()
  await expect(search).toHaveValue('FL05')
  await page.goBack()
  await expect(page.getByRole('heading', { name: 'Poppy' })).toBeVisible()
  await page.goForward()
  await expect(search).toHaveValue('FL05')
  await page.goto('/rabbits/absent/edit')
  await expect(page.getByText(/Record not found/)).toBeVisible()
  await expect(page.getByRole('button', { name: 'Save' })).toHaveCount(0)
  await page.getByRole('link', { name: 'Back to Rabbits' }).click()
  await expect(page.getByRole('link', { name: /Poppy/ })).toBeVisible()
})

test('account HTML includes saved records without a client data request and sign-out hides the herd', async ({
  page,
  browser,
}) => {
  await signIn(page)
  const saving = page.waitForRequest(
    (req) => req.method() === 'POST' && req.url().includes('/_serverFn/'),
  )
  await importTestHerd(page)
  const mutation = await saving
  await page.getByRole('link', { name: /Poppy/ }).click()
  const requests: string[] = []
  page.on('request', (req) => {
    if (/\/(?:_serverFn|api)\//.test(req.url())) requests.push(req.url())
  })
  const response = await page.reload()
  expect(response?.headers()['cache-control']).toContain('no-store')
  expect(await response?.text()).toMatch(/<h1[^>]*>Poppy<\/h1>/)
  await waitForAccount(page)
  await page.getByRole('button', { name: 'Export', exact: true }).click()
  const download = page.waitForEvent('download')
  await page.getByRole('button', { name: 'IAGARB PDF' }).click()
  await download
  await expect(page.getByRole('heading', { name: 'Poppy' })).toBeVisible()
  expect(requests).toEqual([])

  const anon = await browser.newContext()
  // Stop before the isolated OAuth provider signs this context in.
  const privatePage = await anon.request.get(page.url(), { maxRedirects: 0 })
  expect(privatePage.status()).toBeGreaterThanOrEqual(300)
  expect(privatePage.status()).toBeLessThan(400)
  const login = new URL(privatePage.headers().location, page.url())
  expect(login.pathname).toBe('/api/login')
  expect(login.searchParams.get('returnTo')).toBe(new URL(page.url()).pathname)
  expect(await privatePage.text()).not.toContain('Poppy')
  const endpoint = new URL('/api/herd', page.url()).href
  expect((await anon.request.get(endpoint)).status()).toBe(401)
  expect(
    (
      await anon.request.put(endpoint, { headers: { origin: new URL(endpoint).origin }, data: {} })
    ).status(),
  ).toBe(401)
  // The Start mutation has its own HTTP entry point. Check it without a session too.
  const rejected = await anon.request.post(mutation.url(), {
    headers: {
      origin: new URL(page.url()).origin,
      'content-type': mutation.headers()['content-type'],
      'x-tsr-serverfn': 'true',
    },
    data: mutation.postDataBuffer()!,
  })
  expect(await rejected.text()).toContain('Your session expired')
  await anon.close()

  await page.getByRole('button', { name: 'Account' }).click()
  await page.getByRole('button', { name: 'Sign out' }).click()
  await expect(page.getByRole('link', { name: 'Sign in with Google' })).toBeVisible()
  await expect(page.getByRole('link', { name: /Poppy/ })).toHaveCount(0)
})

test('litter and wool edits are addressable and persist on reload', async ({ page }) => {
  await signIn(page)
  await importTestHerd(page)
  for (const [section, field] of [
    ['Litters', 'Date bred'],
    ['Wool', 'Prime (g)'],
  ]) {
    await page.getByRole('navigation').getByText(section).click()
    await page.getByRole('main').getByRole('link', { name: /Maple/ }).first().click()
    await expect(page).toHaveURL(new RegExp('/' + section.toLowerCase() + '/[^/]+/edit$'))
    const url = page.url()
    await expect(page.getByLabel(field, { exact: true })).toBeVisible()
    await page.reload()
    await expect(page.getByLabel(field, { exact: true })).toBeVisible()
    await waitForAccount(page)
    await page.getByLabel('Notes').fill(section + ' notes')
    await page.getByRole('button', { name: 'Save' }).click()
    await expect(page.getByRole('heading', { name: new RegExp(section) })).toBeVisible()
    await page.goto(url)
    await expect(page.getByLabel('Notes')).toHaveValue(section + ' notes')
    await page.getByRole('button', { name: 'Cancel' }).click()
  }
})

test('a second account cannot read a record by URL or change the first account’s herd', async ({
  page,
  browser,
}) => {
  await signIn(page)
  await importTestHerd(page)
  await page.getByRole('link', { name: /Poppy/ }).click()
  await expect(page.getByRole('heading', { name: 'Poppy' })).toBeVisible()
  const second = await browser.newPage()
  try {
    await second.goto(new URL('/api/login', page.url()).href)
    await waitForAccount(second)
    const response = await second.request.get(page.url())
    const html = await response.text()
    expect(html).toContain('Record not found')
    expect(html).not.toContain('Poppy')
    await second.getByRole('link', { name: 'Add rabbit' }).click()
    await second.getByLabel('Name', { exact: true }).fill('Second herd')
    await second.getByRole('button', { name: 'Save' }).click()
    await expect(second.getByRole('heading', { name: 'Second herd' })).toBeVisible()
    await second.reload()
    await expect(second.getByRole('heading', { name: 'Second herd' })).toBeVisible()
    await waitForAccount(second)
    // Both accounts have a rabbit with ID 1. A foreign URL must not open either one.
    const own = new URL(second.url())
    expect(own.pathname).toMatch(/^\/[a-f0-9]{32}\/1$/)
    const foreign = new URL('1', page.url()).href
    expect(foreign).not.toBe(own.href)
    const older = foreign.replace(/\/1$/, '/rabbits/1')
    for (const url of [foreign, older, older + '/edit']) {
      await second.goto(url)
      await expect(second.getByText(/Record not found/)).toBeVisible()
      await expect(second.getByRole('button', { name: /Save|Export$/ })).toHaveCount(0)
      await expect(second.getByText('Second herd')).toHaveCount(0)
    }
    const first = await page.reload()
    await waitForAccount(page)
    expect(await first?.text()).not.toContain('Second herd')
    await expect(page.getByRole('heading', { name: 'Poppy' })).toBeVisible()
  } finally {
    await second.close()
  }
})

test('old rabbit bookmarks keep the view and filters and a new link survives sign-in', async ({
  page,
}) => {
  await page.setExtraHTTPHeaders({ 'x-test-account': randomUUID() })
  await signIn(page)
  await importTestHerd(page)
  const path = await page.getByRole('link', { name: /Poppy/ }).getAttribute('href')
  expect(path).toMatch(/^\/[a-f0-9]{32}\/5$/)
  const older = path!.replace(/\/5$/, '/rabbits/5')
  await page.goto(older)
  await expect(page).toHaveURL(path!)
  await expect(page.getByRole('heading', { name: 'Poppy' })).toBeVisible()
  for (const view of ['', '/edit']) {
    const suffix = view + '?q=FL05&filter=active'
    const response = await page.goto('/rabbits/5' + suffix)
    expect(response?.request().redirectedFrom()).toBeTruthy()
    await expect(page).toHaveURL((view ? older : path) + suffix)
  }
  const bookmark = page.url()
  await page.context().clearCookies()
  await page.goto(bookmark)
  await expect(page.getByText('Poppy')).toHaveCount(0)
  await page.getByRole('link', { name: 'Sign in with Google' }).click()
  await expect(page).toHaveURL(bookmark)
  await expect(page.getByLabel('Name', { exact: true }).first()).toHaveValue('Poppy')
})

test('the former pedigree page is no longer routed', async ({ page }) => {
  await signIn(page)
  await importTestHerd(page)
  await page.getByRole('link', { name: /Poppy/ }).click()
  await expect(page.getByRole('heading', { name: 'Poppy' })).toBeVisible()
  const owner = new URL(page.url()).pathname.split('/')[1]
  for (const path of ['/rabbits/5/pedigree', `/${owner}/rabbits/5/pedigree`]) {
    const response = await page.goto(path)
    expect(response?.status()).toBe(404)
    await expect(page.getByText(/Page not found/)).toBeVisible()
  }
})
