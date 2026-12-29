import { test, expect } from '@playwright/test'
import { randomUUID } from 'node:crypto'
import { signIn } from './signIn'
import { importTestHerd } from './importTestHerd'

test.use({ viewport: { width: 375, height: 780 } })
test('navigation fits a phone with sign-in enabled', async ({ page }) => {
  await signIn(page)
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

test('the account photo fits in the header and falls back to an initial', async ({
  page,
  browser,
}) => {
  await signIn(page)
  await importTestHerd(page)
  await expect(page.getByRole('link', { name: /Poppy/ })).toBeVisible()
  const avatar = page.getByRole('img', { name: 'Sample' })
  const photo = avatar.locator('img')
  await expect(photo).toHaveAttribute('src', '/rabbit.svg?avatar=sample')
  await expect
    .poll(() => photo.evaluate((img: HTMLImageElement) => img.naturalWidth))
    .toBeGreaterThan(0)
  await expect(page.getByRole('button', { name: 'Account' })).toBeInViewport({ ratio: 1 })
  await expect(page.getByRole('button', { name: 'Sign out' })).toBeHidden()
  expect(await page.locator('body').evaluate((b) => b.scrollWidth)).toBeLessThanOrEqual(375)

  // Give the failed request a fresh image cache, keeping the same signed-in session.
  const cold = await browser.newPage({
    storageState: await page.context().storageState(),
    viewport: page.viewportSize(),
  })
  try {
    await cold.route('**/rabbit.svg?avatar=sample', (route) => route.fulfill({ status: 404 }))
    const missing = cold.waitForResponse('**/rabbit.svg?avatar=sample')
    await cold.goto(page.url())
    expect((await missing).status()).toBe(404)
    await expect(cold.getByRole('img', { name: 'Sample' })).toHaveText('S')
  } finally {
    await cold.close()
  }
})

test('a session from before photo support recovers on a document load just once', async ({
  page,
}) => {
  test.skip(!!process.env.RABBITRY_URL, 'Uses the isolated test login')
  await page.setExtraHTTPHeaders({ 'x-test-account': randomUUID(), 'x-test-legacy-session': '1' })
  const callbacks: string[] = []
  page.on('request', (request) => {
    if (request.url().includes('/api/callback?')) callbacks.push(request.url())
  })
  const target = '/rabbits?q=Fern'
  const response = page.waitForResponse((res) => res.url().endsWith(target) && res.status() === 200)
  await signIn(page, '/api/login?' + new URLSearchParams({ returnTo: target }))
  await expect(page).toHaveURL(target)
  expect(await (await response).text()).toContain('/rabbit.svg?avatar=sample')
  const header = page.getByRole('img', { name: 'Sample' }).locator('img')
  await expect(header).toHaveAttribute('src', '/rabbit.svg?avatar=sample')
  await page.getByRole('button', { name: 'Account' }).click()
  await expect(page.getByRole('dialog', { name: 'Account' }).locator('img')).toBeVisible()
  await page.reload()
  await expect(header).toHaveAttribute('src', '/rabbit.svg?avatar=sample')
  expect(callbacks).toHaveLength(2)
})

test('a declined silent refresh keeps the account usable without a redirect loop', async ({
  page,
}) => {
  await page.setExtraHTTPHeaders({ 'x-test-legacy-session': '1', 'x-test-deny-photo': '1' })
  let attempts = 0
  page.on('request', (request) => {
    if (request.url().includes('/api/callback?error=login_required')) attempts++
  })
  await signIn(page)
  const avatar = page.getByRole('img', { name: 'Sample' })
  await expect(avatar).toHaveText('S')
  await page.reload()
  await expect(avatar).toHaveText('S')
  expect(attempts).toBe(1)
})

test('blocked Google photos recover in the header and account menu', async ({ page }) => {
  await page.setExtraHTTPHeaders({ 'x-test-google-photo': '1' })
  await page.route('https://lh3.googleusercontent.com/**', (route) =>
    route.fulfill({ status: 429 }),
  )
  await signIn(page)
  const header = page.getByRole('img', { name: 'Sample' }).locator('img')
  await expect(header).toHaveAttribute('src', '/api/account-photo')
  await page.getByRole('button', { name: 'Account' }).click()
  const menu = page.getByRole('dialog', { name: 'Account' }).locator('img')
  for (const image of [header, menu]) {
    await expect(image).toBeVisible()
    await expect.poll(() => image.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBe(1)
  }
  await page.reload()
  await expect(header).toHaveAttribute('src', '/api/account-photo')
})

test.describe('touch workflows', () => {
  test.use({ viewport: { width: 320, height: 640 }, hasTouch: true, isMobile: true })

  test.beforeEach(async ({ page }) => {
    await signIn(page)
    await importTestHerd(page)
  })

  test('account slides over the register without navigating or clearing the search', async ({
    page,
  }) => {
    const search = page.getByLabel('Search records')
    await search.fill('German')
    await expect(page).toHaveURL(/q=German/)
    const position = () => page.evaluate(() => [location.href, history.length, window.scrollY])
    await page.evaluate(() => window.scrollTo(0, 20))
    const before = await position()
    const account = page.getByRole('button', { name: 'Account' })
    // Tap the visible part without scrolling the header back into view.
    const box = (await account.boundingBox())!
    await page.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2)
    const panel = page.getByRole('dialog', { name: 'Account' })
    await expect.poll(() => panel.boundingBox()).toEqual({ x: 0, y: 0, width: 320, height: 640 })
    await expect(panel.getByText('sample@example.org')).toBeVisible()
    expect(await position()).toEqual(before)
    await panel.getByRole('button', { name: 'Back' }).tap()
    await expect(panel).toBeHidden()
    await expect(search).toHaveValue('German')
    expect(await position()).toEqual(before)
    await account.tap()
    await panel.getByRole('button', { name: 'Sign out' }).tap()
    await expect(page.getByRole('link', { name: 'Sign in with Google' })).toBeVisible()
  })

  test('export rabbits to CSV from the account panel', async ({ page }) => {
    const header = page.getByRole('banner')
    await expect(header.getByRole('button')).toHaveCount(1)
    await header.getByRole('img', { name: 'Sample' }).tap()
    const panel = page.getByRole('dialog', { name: 'Account' })
    const link = panel.getByRole('link', { name: 'Export database' })
    await expect(link).toHaveAttribute('href', '/export')
    const document = page.waitForResponse(
      (response) => response.request().isNavigationRequest() && response.url().endsWith('/export'),
    )
    await link.locator('svg.lucide-upload').tap()
    expect((await document).status()).toBe(200)
    await expect(page.getByRole('heading', { name: 'Export database' })).toBeVisible()
    await expect(page.getByRole('dialog', { name: 'Account' })).toBeHidden()
    const csv = page.getByRole('button', { name: /Kintraks/ })
    await expect(csv).toBeInViewport({ ratio: 1 })
    const download = page.waitForEvent('download')
    await csv.tap()
    const file = await download
    expect(file.suggestedFilename()).toMatch(/^RabbitTree-\d{4}-\d{2}-\d{2}\.csv$/)
    const chunks = []
    for await (const chunk of await file.createReadStream()) chunks.push(chunk)
    expect(Buffer.concat(chunks).toString()).toContain('Poppy')
  })

  test('import opens from the profile photo and returns to the register on cancel', async ({
    page,
  }) => {
    await page.getByRole('img', { name: 'Sample' }).tap()
    const link = page.getByRole('link', { name: 'Import database' })
    await expect(link).toHaveAttribute('href', '/import')
    await link.locator('svg.lucide-download').tap()
    await expect(page).toHaveURL('/import')
    await expect(page.getByRole('dialog')).toHaveCount(0)
    await expect(page.getByRole('heading', { name: 'Import database' })).toBeVisible()
    const choose = page.getByRole('button', { name: 'Choose file' })
    await expect(choose).toBeInViewport({ ratio: 1 })
    const picker = page.waitForEvent('filechooser')
    await choose.tap()
    await (
      await picker
    ).setFiles({
      name: 'new.csv',
      mimeType: 'text/csv',
      buffer: Buffer.from('Id,Name\n1,Indigo'),
    })
    await expect(page.getByRole('button', { name: 'Add to herd' })).toBeInViewport({ ratio: 1 })
    await page.getByRole('link', { name: 'Cancel' }).tap()
    await expect(page).toHaveURL('/')
    await expect(page.getByRole('link', { name: /Poppy/ })).toBeVisible()
    await expect(page.getByRole('link', { name: /Indigo/ })).toHaveCount(0)
  })

  test('adding a CSV keeps the original herd after reload', async ({ page }) => {
    await page.goto('/import')
    await page.locator('input[type=file]:enabled').setInputFiles({
      name: 'new.csv',
      mimeType: 'text/csv',
      buffer: Buffer.from('Id,Name\n1,Indigo'),
    })
    await page.getByRole('button', { name: 'Add to herd' }).tap()
    await expect(page).toHaveURL('/rabbits')
    await page.reload()
    await expect(page.getByRole('link', { name: /Poppy/ })).toBeVisible()
    await expect(page.getByRole('link', { name: /Indigo/ })).toBeVisible()
  })

  for (const action of ['Import', 'Export']) {
    test(`the account menu can open ${action} even if the client fails to start`, async ({
      page,
    }) => {
      await page.route('**/src/router.tsx*', (route) => route.abort(), { times: 1 })
      await page.reload()
      const account = page.getByRole('button', { name: 'Account' })
      await account.getByRole('img', { name: 'Sample' }).tap()
      const panel = page.getByRole('dialog', { name: 'Account' })
      await panel.getByRole('button', { name: 'Back' }).tap()
      await expect(panel).toBeHidden()
      await account.tap()
      await panel.getByRole('link', { name: `${action} database` }).tap()
      await expect(page).toHaveURL('/' + action.toLowerCase())
      await expect(
        page.getByRole('button', { name: action === 'Export' ? /Full backup/ : /Choose file/ }),
      ).toBeEnabled()
    })
  }

  test('return to the filtered herd and switch between dated records', async ({ page }) => {
    await page.getByRole('button', { name: 'Active' }).tap()
    const search = page.getByLabel('Search records')
    await search.fill('FL05')
    await page.getByRole('link', { name: /Poppy.*Doe.*FL05/ }).tap()
    await page.getByRole('banner').getByRole('link', { name: 'Rabbits' }).first().tap()
    await expect(search).toHaveValue('FL05')
    await expect(page.getByRole('button', { name: 'Active' })).toHaveAttribute(
      'aria-pressed',
      'true',
    )
    const nav = page.getByRole('navigation')
    await nav.getByText('Litters').tap()
    await expect(
      page.getByRole('link', { name: /Maple × Ash.*2 weaned.*03\/18\/2025/ }),
    ).toBeVisible()
    await nav.getByText('Wool').tap()
    await page
      .getByRole('link', { name: /Maple.*245 g prime.*14 g thirds.*06\/01\/2025.*4150 g/ })
      .tap()
    await expect(page.getByLabel('Prime (g)')).toHaveValue('245')
    await page.getByRole('button', { name: 'Cancel' }).tap()
    await expect(nav.getByText('Wool')).toHaveAttribute('aria-current', 'page')
  })

  test('save and validation stay in reach on a long form', async ({ page }) => {
    await page.getByRole('link', { name: 'Add rabbit' }).tap()
    await page.getByText('More details').tap()
    await page.getByLabel('Notes').fill('New addition')
    await page.getByLabel('Notes').scrollIntoViewIfNeeded()
    const save = page.getByRole('button', { name: 'Save' })
    await expect(save).toBeInViewport({ ratio: 1 })
    await save.tap()
    await expect(page.getByRole('alert')).toBeInViewport()
    await page.getByLabel('Name', { exact: true }).fill('Holly')
    await save.tap()
    await expect(page.getByRole('heading', { name: 'Holly' })).toBeVisible()
    await expect(page.getByText('New addition')).toBeVisible()
  })

  test('the first Export tap opens the menu even before the page scripts arrive', async ({
    page,
  }) => {
    await page.getByRole('link', { name: /Poppy/ }).tap()
    await expect(page.getByRole('heading', { name: 'Poppy' })).toBeVisible()
    let resume!: () => void
    const scripts = new Promise<void>((resolve) => {
      resume = resolve
    })
    await page.route('**/*', async (route) => {
      if (route.request().resourceType() === 'script') await scripts
      await route.continue()
    })
    const menu = page.getByRole('dialog', { name: 'Export Poppy' })
    const pdf = menu.getByRole('button', { name: 'Download IAGARB PDF' })
    const tree = menu.getByRole('button', { name: 'Download Horizontal tree PDF' })
    try {
      await page.reload({ waitUntil: 'commit' })
      await page.getByRole('button', { name: 'Export', exact: true }).tap()
      await expect(menu).toBeInViewport({ ratio: 1 })
      await expect(pdf).toBeDisabled()
      await expect(tree).toBeDisabled()
      await menu.getByRole('button', { name: 'Close' }).tap()
      await expect(menu).toBeHidden()
      await page.getByRole('button', { name: 'Export', exact: true }).tap()
      await expect(menu).toBeVisible()
    } finally {
      resume()
    }
    await expect(pdf).toBeEnabled()
    await expect(tree).toBeEnabled()
    const download = page.waitForEvent('download')
    await pdf.tap()
    expect((await download).suggestedFilename()).toContain('Poppy')
    await expect(menu).toBeHidden()
  })

  test('edit judging details and switch export formats on a phone', async ({ page }) => {
    await page.getByRole('link', { name: /Poppy/ }).tap()
    await page.getByRole('link', { name: 'Edit', exact: true }).tap()
    await page.getByText('Judging', { exact: true }).tap()
    await page.getByLabel('Location').fill('Salem')
    await page.getByLabel('Age at judging').fill('8 months')
    await page.getByLabel('Comments').fill('Excellent texture')
    expect(await page.locator('body').evaluate((body) => body.scrollWidth)).toBeLessThanOrEqual(320)
    await page.getByRole('button', { name: 'Save' }).tap()
    await page.getByRole('group', { name: 'Judging' }).locator('summary').tap()
    await expect(page.getByText('Salem')).toBeVisible()
    await page.getByRole('button', { name: 'Export', exact: true }).tap()
    await page.getByRole('button', { name: 'QR code' }).tap()
    await page.getByRole('button', { name: 'Back to export options' }).tap()
    const download = page.waitForEvent('download')
    await page.getByRole('button', { name: 'IAGARB PDF' }).tap()
    expect((await download).suggestedFilename()).toContain('Poppy')
    await expect(page.getByRole('dialog')).toBeHidden()
    await expect(page.getByText('Salem')).toBeVisible()
  })

  test('retry a failed pedigree download on a phone', async ({ page }) => {
    await page.getByRole('link', { name: /Poppy/ }).tap()
    await page.getByRole('button', { name: 'Export', exact: true }).tap()
    await page.route('**/iagarb-template.pdf', (route) => route.abort(), { times: 1 })
    const pdf = page.getByRole('button', { name: 'IAGARB PDF' })
    await pdf.tap()
    await expect(page.getByRole('alert')).toContainText('Could not load the IAGARB form')
    const tree = page.getByRole('button', { name: 'Horizontal tree PDF' })
    await expect(tree).toBeInViewport({ ratio: 1 })
    const treeDownload = page.waitForEvent('download')
    await tree.tap()
    expect((await treeDownload).suggestedFilename()).toBe('Poppy – Horizontal tree.pdf')
    await expect(page.getByRole('dialog')).toBeHidden()
    await page.getByRole('button', { name: 'Export', exact: true }).tap()
    const download = page.waitForEvent('download')
    await pdf.tap()
    expect((await download).suggestedFilename()).toContain('Poppy')
    await expect(page.getByRole('dialog')).toBeHidden()
    await expect(page.getByRole('link', { name: 'Maple' })).toBeVisible()
  })
})
