import { randomUUID } from 'node:crypto'
import { expect, test, type Page } from '@playwright/test'
import { importTestHerd } from './importTestHerd'
import { signIn, waitForAccount } from './signIn'

function unit(page: Page, weight: 'Body' | 'Wool', system: 'Metric' | 'Imperial') {
  return page
    .getByRole('radiogroup', { name: weight + ' weight' })
    .getByRole('radio', { name: system })
}

async function openSettings(page: Page) {
  await page.getByRole('button', { name: 'Account' }).click()
  await page.getByRole('link', { name: 'Settings' }).click()
  await expect(page.getByRole('heading', { name: 'Settings' })).toBeVisible()
}

async function openAppearance(page: Page) {
  await openSettings(page)
  await page.getByRole('link', { name: 'Appearance' }).click()
  await expect(page).toHaveURL(/\/settings\/appearance$/)
  await expect(page.getByLabel('Farm address')).toHaveCount(0)
}

test('units are private, available before the first record and cached across navigation', async ({
  page,
  browser,
}) => {
  const account = randomUUID()
  await page.setExtraHTTPHeaders({ 'x-test-account': account })
  await signIn(page)
  const requests: string[] = []
  page.on('request', (req) => {
    if (req.isNavigationRequest() || req.url().includes('/_serverFn/')) requests.push(req.method())
  })
  await openAppearance(page)
  await expect(unit(page, 'Body', 'Metric')).toBeChecked()
  await expect(unit(page, 'Wool', 'Metric')).toBeChecked()
  const saving = page.waitForRequest((req) => req.method() === 'POST')
  await unit(page, 'Body', 'Imperial').check()
  await expect(page.getByRole('status')).toHaveText('Saved')
  const mutation = await saving
  await page.getByRole('link', { name: 'RabbitTree home' }).click()
  await page.getByRole('link', { name: 'Add rabbit' }).click()
  await expect(page.getByLabel('Weight (lb)')).toBeVisible()
  expect(requests).toEqual(['POST'])
  await page.getByLabel('Name', { exact: true }).fill('Hazel')
  await page.getByLabel('Weight (lb)').fill('5.5')
  await page.getByRole('button', { name: 'Save' }).click()
  await expect(page.getByText('5.5 lb')).toBeVisible()
  const response = await page.reload()
  expect(await response?.text()).toContain('5.5 lb')
  await waitForAccount(page)
  const herd = await (await page.request.get('/api/herd')).json()
  expect(herd.data.rabbits[0].weight).toBe('2494.758035')
  expect(herd.version).toBe(1)

  const second = await browser.newPage()
  try {
    const settings = new URL('/settings/appearance', page.url()).href
    const anonymous = await second.request.get(settings)
    expect(await anonymous.text()).not.toContain('Measurement units')
    const rejected = await second.request.post(mutation.url(), {
      headers: {
        origin: new URL(settings).origin,
        'content-type': mutation.headers()['content-type'],
        'x-tsr-serverfn': 'true',
      },
      data: mutation.postDataBuffer()!,
    })
    expect(await rejected.text()).toContain('Your session expired')
    await signIn(second, new URL('/api/login', settings).href)
    await openAppearance(second)
    await expect(unit(second, 'Body', 'Metric')).toBeChecked()
    await expect(unit(second, 'Wool', 'Metric')).toBeChecked()
    await second.setExtraHTTPHeaders({ 'x-test-account': account })
    await signIn(second, new URL('/api/login?returnTo=/settings/appearance', settings).href)
    await expect(unit(second, 'Body', 'Imperial')).toBeChecked()
    await expect(unit(second, 'Wool', 'Metric')).toBeChecked()
  } finally {
    await second.close()
  }
})

test('changing wool while body weight is saving keeps both selections', async ({ page }) => {
  await signIn(page)
  await openAppearance(page)
  const held = page.waitForRequest((request) => request.method() === 'POST')
  const { promise, resolve } = Promise.withResolvers<void>()
  await page.route(
    '**/_serverFn/**',
    async (route) => {
      await promise
      await route.continue()
    },
    { times: 1 },
  )
  try {
    await unit(page, 'Body', 'Imperial').check()
    await held
    const saved = page.waitForResponse((response) => response.request().method() === 'POST')
    await unit(page, 'Wool', 'Imperial').check()
    await saved
    await expect(page.getByRole('status')).toHaveText('Saving…')
  } finally {
    resolve()
  }
  await expect(page.getByRole('status')).toHaveText('Saved')
  await page.reload()
  await expect(unit(page, 'Body', 'Imperial')).toBeChecked()
  await expect(unit(page, 'Wool', 'Imperial')).toBeChecked()
})

test('wool weights convert in the list, detail and editor without rounding untouched fields', async ({
  page,
}) => {
  await signIn(page)
  await importTestHerd(page)
  const read = async () => (await page.request.get('/api/herd')).json()
  const original = await read()
  await openAppearance(page)
  await unit(page, 'Wool', 'Imperial').check()
  await expect(page.getByRole('status')).toHaveText('Saved')
  expect(await read()).toEqual(original)
  await page.getByRole('navigation').getByText('Rabbits').click()
  await page.getByRole('link', { name: /Maple/ }).click()
  await expect(page.getByText(/8.64 oz prime · 1.13 oz grade 2/)).toBeVisible()
  await page.getByRole('navigation').getByText('Wool').click()
  await expect(page.getByText('Prime (oz)')).toBeVisible()
  await expect(page.getByText('Thirds (oz)')).toBeVisible()
  await expect(page.getByText('Date sheared')).toBeVisible()
  await expect(page.getByText('Weight (g)')).toBeVisible()
  await expect(page.getByRole('link', { name: /Maple.*0\.49.*06\/01\/2025.*4150/ })).toBeVisible()
  await openAppearance(page)
  await unit(page, 'Body', 'Imperial').check()
  await expect(page.getByRole('status')).toHaveText('Saved')
  await page.goto('/wool')
  await expect(page.getByText('Weight (lb)')).toBeVisible()
  await expect(page.getByRole('link', { name: /Maple.*0\.49.*06\/01\/2025.*9\.15/ })).toBeVisible()
  await page.getByLabel('Search records').fill('8.64')
  await page.getByRole('link', { name: /Maple/ }).click()
  await expect(page.getByLabel('Prime (oz)')).toHaveValue('8.64')
  await expect(page.getByLabel('Grade 2 (oz)')).toHaveValue('1.13')
  await expect(page.getByLabel('Thirds (oz)')).toHaveValue('0.49')
  await expect(page.getByLabel('Body weight (lb)')).toHaveValue('9.15')
  await page.getByLabel('Notes').fill('Spring')
  await page.getByLabel('Thirds (oz)').fill('2')
  await page.getByLabel('Shearing date').fill('2025-06-12')
  await page.getByLabel('Body weight (lb)').fill('9')
  await page.getByRole('button', { name: 'Save' }).click()
  await expect(page.getByRole('heading', { name: /Wool/ })).toBeVisible()
  expect((await read()).data.wool[0]).toEqual({
    ...original.data.wool[0],
    notes: 'Spring',
    combings: '56.69904625',
    date: '2025-06-12',
    bodyWeight: '4082.33133',
  })
  await openAppearance(page)
  await unit(page, 'Wool', 'Metric').check()
  await expect(page.getByRole('status')).toHaveText('Saved')
  await expect(unit(page, 'Body', 'Imperial')).toBeChecked()
  await unit(page, 'Body', 'Metric').check()
  await expect(page.getByRole('status')).toHaveText('Saved')
  await page.goto('/wool')
  await expect(page.getByText('Prime (g)')).toBeVisible()
  await expect(page.getByText('245', { exact: true })).toBeVisible()
  await expect(page.getByText('Weight (g)')).toBeVisible()
  await expect(
    page.getByRole('link', { name: /Maple.*56\.69904625.*06\/12\/2025.*4082\.33133/ }),
  ).toBeVisible()
})

test.describe('touch settings', () => {
  test.use({ viewport: { width: 360, height: 780 }, hasTouch: true })

  test('choose a different personal address and remove an extra address', async ({ page }) => {
    await signIn(page)
    await openSettings(page)
    const primary = page.getByLabel('Personal address')
    const extra = page.getByLabel('Additional address 1')
    const save = page.getByRole('button', { name: 'Save contact details' })
    await primary.fill('Home')
    await page.getByRole('button', { name: 'Add another address' }).tap()
    await extra.fill('PO Box 101')
    await page.getByRole('button', { name: 'Use on pedigree' }).tap()
    await expect(primary).toHaveValue('PO Box 101')
    await expect(extra).toHaveValue('Home')
    await save.tap()
    await expect(page.getByRole('status')).toHaveText('Contact details saved')
    await page.reload()
    await expect(primary).toHaveValue('PO Box 101')
    await expect(extra).toHaveValue('Home')
    await page.getByRole('button', { name: 'Remove' }).tap()
    await save.tap()
    await expect(page.getByRole('status')).toHaveText('Contact details saved')
    await page.reload()
    await expect(primary).toHaveValue('PO Box 101')
    await expect(extra).toHaveCount(0)
  })

  test('a failed save restores the selection and can be retried', async ({ page }) => {
    await signIn(page)
    await page.getByRole('button', { name: 'Account' }).tap()
    await page.getByRole('link', { name: 'Settings' }).tap()
    await page.getByRole('link', { name: 'Appearance' }).tap()
    await page.route('**/_serverFn/**', (route) => route.abort(), { times: 1 })
    await unit(page, 'Wool', 'Imperial').tap()
    await expect(page.getByRole('alert')).toContainText('Could not save')
    await expect(unit(page, 'Wool', 'Metric')).toBeChecked()
    await unit(page, 'Wool', 'Imperial').tap()
    await expect(page.getByRole('status')).toHaveText('Saved')
    await page.reload()
    await expect(unit(page, 'Wool', 'Imperial')).toBeChecked()
    await expect(unit(page, 'Body', 'Metric')).toBeChecked()
  })
})

test('pedigree contact details survive reload, stay private and preserve a stale draft', async ({
  page,
  context,
  browser,
}) => {
  await signIn(page)
  await openSettings(page)
  await expect(page.getByRole('link', { name: 'General' })).toHaveAttribute('aria-current', 'page')
  await expect(page.getByRole('radio', { name: /Metric/ })).toHaveCount(0)
  await expect(page.getByLabel('Name', { exact: true })).toHaveValue('Sample')
  await page.getByLabel('Farm name').fill('Cove Hill')
  await page.getByLabel('Farm address').fill('20 Farm Road')
  await page.getByRole('link', { name: 'Appearance' }).click()
  await page.getByRole('link', { name: 'General' }).click()
  await expect(page.getByLabel('Farm address')).toHaveValue('20 Farm Road')
  const second = await context.newPage()
  await second.goto('/settings')
  await waitForAccount(second)
  await second.getByLabel('Personal address').fill('Unsaved address')
  await page.getByLabel('Name', { exact: true }).fill('Taylor Smith')
  await page.getByLabel('Personal address').fill('17 Cove Lane\nSalem, OR')
  await page.getByLabel('Phone number').fill('503-555-0112')
  await page.getByRole('button', { name: 'Save contact details' }).click()
  await expect(page.getByText('Contact details saved')).toBeVisible()
  await second.getByRole('button', { name: 'Save contact details' }).click()
  await expect(second.getByRole('alert')).toContainText('changed in another tab')
  await expect(second.getByLabel('Personal address')).toHaveValue('Unsaved address')
  await second.close()
  const response = await page.reload()
  const html = await response?.text()
  expect(html).toContain('17 Cove Lane')
  expect(html).toContain('20 Farm Road')
  await expect(page.getByLabel('Farm name')).toHaveValue('Cove Hill')
  await expect(page.getByLabel('Farm address')).toHaveValue('20 Farm Road')
  await expect(page.getByLabel('Name', { exact: true })).toHaveValue('Taylor Smith')
  await expect(page.getByLabel('Personal address')).toHaveValue('17 Cove Lane\nSalem, OR')
  await expect(page.getByLabel('Phone number')).toHaveValue('503-555-0112')
  const other = await browser.newPage()
  try {
    const settings = page.url()
    expect(await (await other.request.get(settings)).text()).not.toContain('17 Cove Lane')
    await signIn(other, new URL('/api/login?returnTo=/settings', settings).href)
    await expect(other.getByLabel('Farm address')).toHaveValue('')
    await expect(other.getByLabel('Personal address')).toHaveValue('')
    await expect(other.getByLabel('Phone number')).toHaveValue('')
  } finally {
    await other.close()
  }
})
