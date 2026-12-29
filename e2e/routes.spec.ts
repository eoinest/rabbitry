import { randomUUID } from 'node:crypto'
import { expect, test } from '@playwright/test'
import { signIn, waitForAccount } from './signIn'
import { importTestHerd, rabbitPath } from './importTestHerd'

test('URLs retain search, filters, records, and browser history', async ({ page }) => {
  await signIn(page)
  await importTestHerd(page)
  const search = page.getByLabel('Search records')
  await expect(search).toHaveAttribute('placeholder', 'Name, tattoo, or breed')
  await page.getByRole('button', { name: 'Active', exact: true }).click()
  await expect(page).toHaveURL(/filter=active/)
  await search.fill('FL05')
  await expect(page).toHaveURL(/q=FL05/)
  await page.getByRole('link', { name: /Poppy/ }).click()
  await expect(page.getByRole('heading', { name: 'Poppy' })).toBeVisible()
  const record = new URL(page.url())
  expect(record.pathname).toMatch(rabbitPath)
  expect(record.searchParams.get('q')).toBe('FL05')
  expect(record.searchParams.get('filter')).toBe('active')
  await page.getByRole('link', { name: 'Edit' }).click()
  await expect(page).toHaveURL(
    record.origin + record.pathname.replace(/\/([^/]+)$/, '/rabbits/$1/edit') + record.search,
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
  await page.goto('/' + record.pathname.split('/')[1] + '/rabbits/' + randomUUID() + '/edit')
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

test('litters distinguish missing counts from zero butchered or kept', async ({ page }) => {
  await signIn(page)
  await importTestHerd(page)
  await page.getByRole('navigation').getByText('Litters').click()
  await expect(page.getByText('Born or bred')).toHaveCount(0)
  await expect(page.getByText('Butchered', { exact: true })).toBeVisible()
  await expect(page.getByText('Kept', { exact: true })).toBeVisible()
  await page.getByRole('link', { name: /Maple Ash 2 2 — —/ }).click()
  await page.getByLabel('Butchered').fill('0')
  await page.getByLabel('Kept').fill('2')
  await page.getByRole('button', { name: 'Save' }).click()
  const litter = page.getByRole('link', { name: /Maple Ash 2 2 0 2/ })
  await expect(litter).toBeVisible()
  await page.reload()
  await expect(litter).toBeVisible()
  await page.setViewportSize({ width: 375, height: 780 })
  await expect(page.getByRole('link', { name: /Maple × Ash.*0 butchered.*2 kept/ })).toBeVisible()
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
    await signIn(second, new URL('/api/login', page.url()).href)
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
    // The wrong owner must be rejected even with a valid rabbit ID from this account.
    const own = new URL(second.url())
    expect(own.pathname).toMatch(rabbitPath)
    const foreign = new URL(own.pathname.split('/')[2], page.url()).href
    expect(foreign).not.toBe(own.href)
    const edit = foreign.replace(/\/([^/]+)$/, '/rabbits/$1/edit')
    for (const url of [foreign, edit]) {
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

test('a rabbit edit link retains the search and filter through sign-in', async ({ page }) => {
  await page.setExtraHTTPHeaders({ 'x-test-account': randomUUID() })
  await signIn(page)
  await importTestHerd(page)
  await page.goto('/rabbits?q=FL05&filter=active')
  await page.getByRole('link', { name: /Poppy/ }).click()
  await page.getByRole('link', { name: 'Edit' }).click()
  await expect(page.getByLabel('Name', { exact: true })).toHaveValue('Poppy')
  const bookmark = page.url()
  expect(new URL(bookmark).searchParams.get('q')).toBe('FL05')
  expect(new URL(bookmark).searchParams.get('filter')).toBe('active')
  await page.context().clearCookies()
  await page.goto(bookmark)
  await expect(page.getByText('Poppy')).toHaveCount(0)
  await page.getByRole('link', { name: 'Sign in with Google' }).click()
  await expect(page).toHaveURL(bookmark)
  await expect(page.getByLabel('Name', { exact: true }).first()).toHaveValue('Poppy')
})

test('numeric rabbit IDs and retired paths return 404', async ({ page }) => {
  await signIn(page)
  await importTestHerd(page)
  await page.getByRole('link', { name: /Poppy/ }).click()
  await expect(page.getByRole('heading', { name: 'Poppy' })).toBeVisible()
  const [, owner, rabbitId] = new URL(page.url()).pathname.split('/')
  for (const path of [
    `/${owner}/5`,
    `/${owner}/rabbits/5/edit`,
    `/rabbits/${rabbitId}`,
    `/rabbits/${rabbitId}/edit`,
    `/${owner}/rabbits/${rabbitId}`,
    `/rabbits/${rabbitId}/pedigree`,
    `/${owner}/rabbits/${rabbitId}/pedigree`,
  ]) {
    const response = await page.goto(path)
    expect(response?.status()).toBe(404)
    await expect(page.getByText(/Page not found/)).toBeVisible()
  }
})
