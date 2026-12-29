import { expect, test, type Page } from '@playwright/test'
import { signIn, waitForAccount } from './signIn'
import { importTestHerd, rabbitPath } from './importTestHerd'

async function expectEmptyHerd(page: Page) {
  const main = page.getByRole('main')
  await expect(main.getByRole('link')).toHaveText(['Add rabbit', 'Import file'])
  await expect(main.getByRole('link', { name: 'Import file' })).toHaveAttribute('href', '/import')
  await expect(main.getByRole('button')).toHaveCount(0)
  await expect(main.getByRole('heading')).toHaveCount(0)
}

test('the server requires sign-in before showing the register or a record URL', async ({
  page,
}) => {
  const edit = '/5ea837713e61d9db035105e53d5a586b/rabbits/ac32c20d-cc3c-4eb0-a8dc-dc61e9456262/edit'
  for (const path of ['/', '/export', '/import', '/rabbits/new', edit]) {
    const response = await page.goto(path)
    const html = await response?.text()
    expect(html).toContain('<title>RabbitTree</title>')
    await expect(page.getByRole('heading', { name: 'RabbitTree' })).toBeVisible()
    expect(html).toContain('Sign in with Google')
    expect(html).not.toContain('Add rabbit')
    expect(html).not.toContain('Full backup')
    expect(html).not.toContain('Choose file')
    await expect(page.getByRole('link', { name: 'Sign in with Google' })).toHaveAttribute(
      'href',
      path === '/' ? '/api/login' : '/api/login?returnTo=' + encodeURIComponent(path),
    )
    await expect(page.getByRole('button')).toHaveCount(0)
    await expect(page.getByRole('textbox')).toHaveCount(0)
  }
  await expect(page.getByRole('link', { name: 'Free and open source' })).toBeVisible()
})

test('signing in opens an empty account', async ({ page }) => {
  await signIn(page)
  await expect(page.getByRole('link', { name: 'Free and open source' })).toHaveCount(0)
  await expectEmptyHerd(page)
})

test('an empty account can return from export to add or import records', async ({ page }) => {
  await signIn(page)
  await page.getByRole('button', { name: 'Account' }).click()
  await page.getByRole('link', { name: 'Export database' }).click()
  await expect(page.getByText(/No records to export/)).toBeVisible()
  await page.getByRole('link', { name: 'Back to register' }).click()
  await expectEmptyHerd(page)
})

test('the account dropdown closes on Escape and outside clicks and allows a retry', async ({
  page,
}) => {
  await signIn(page)
  const account = page.getByRole('button', { name: 'Account' })
  const menu = page.getByRole('dialog', { name: 'Account' })
  await expect(page.getByText(/Signed in as/)).toHaveCount(0)
  await account.click()
  await expect(menu.getByText('Sample', { exact: true })).toBeVisible()
  await expect(menu.getByText('sample@example.org')).toBeVisible()
  const avatar = (await account.boundingBox())!
  const dropdown = (await menu.boundingBox())!
  expect(dropdown.y).toBeGreaterThanOrEqual(avatar.y + avatar.height)
  expect(dropdown.x + dropdown.width).toBeCloseTo(avatar.x + avatar.width, 0)
  await page.keyboard.press('Escape')
  await expect(account).toBeFocused()
  await account.click()
  await page.mouse.click(10, 100)
  await expect(menu).toBeHidden()
  await account.click()
  await page.route('**/_serverFn/**', (route) => route.abort(), { times: 1 })
  const signOut = menu.getByRole('button', { name: 'Sign out' })
  await signOut.click()
  await expect(menu.getByRole('alert')).toBeVisible()
  await signOut.click()
  await expect(page.getByRole('link', { name: 'Sign in with Google' })).toBeVisible()
})

test('an expired session returns to sign-in on save', async ({ page }) => {
  await signIn(page)
  await page.getByText('Add rabbit').click()
  await page.getByLabel('Name', { exact: true }).fill('Fern')
  await page.context().clearCookies()
  await page.getByRole('button', { name: 'Save' }).click()
  await expect(page.getByRole('link', { name: 'Sign in with Google' })).toBeVisible()
  await expect(page.getByRole('textbox')).toHaveCount(0)
  await page.getByRole('link', { name: 'Sign in with Google' }).click()
  await expect(page).toHaveURL(/\/rabbits\/new$/)
  await expect(page.getByLabel('Name', { exact: true })).toBeVisible()
})

test('import a herd, download both pedigree PDFs and reload the saved records', async ({
  page,
}) => {
  await signIn(page)
  await importTestHerd(page)
  await page.getByRole('link', { name: /Poppy/ }).click()
  await expect(page.getByRole('link', { name: 'Maple' })).toBeVisible()
  const rabbitUrl = page.url()
  const open = page.getByRole('button', { name: 'Export', exact: true })
  const chooser = page.getByRole('dialog', { name: 'Export Poppy' })
  await open.click()
  await page.keyboard.press('Escape')
  await expect(chooser).toBeHidden()
  await expect(open).toBeFocused()

  const templates: string[] = []
  page.on('request', (request) => {
    if (request.url().endsWith('/iagarb-template.pdf')) templates.push(request.url())
  })
  for (const format of ['Horizontal tree', 'IAGARB']) {
    await open.click()
    const download = page.waitForEvent('download')
    await chooser.getByRole('button', { name: `Download ${format} PDF` }).click()
    const file = await download
    expect(file.suggestedFilename()).toBe(`Poppy – ${format}.pdf`)
    const stream = await file.createReadStream()
    const chunks = []
    for await (const chunk of stream) chunks.push(chunk)
    expect(Buffer.concat(chunks).toString('ascii', 0, 5)).toBe('%PDF-')
    expect(templates).toHaveLength(format === 'IAGARB' ? 1 : 0)
    await expect(chooser).toBeHidden()
    await expect(open).toBeFocused()
  }
  await expect(page).toHaveURL(rabbitUrl)
  await page.reload()
  await expect(page.getByRole('link', { name: 'Maple' })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Poppy' })).toBeVisible()
})
test('account record persists and can be deleted', async ({ page }) => {
  await signIn(page)
  await page.getByText('Add rabbit').click()
  await page.getByLabel('Name', { exact: true }).fill('Meadow')
  await expect(page.getByRole('link', { name: 'Free and open source' })).toHaveCount(0)
  await page.getByLabel('Tattoo', { exact: true }).fill('FM002')
  await page.getByText('Save', { exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Meadow' })).toBeVisible()
  const record = new URL(page.url())
  expect(record.pathname).toMatch(rabbitPath)
  await expect(page.getByRole('main')).not.toContainText(record.pathname.split('/')[2])
  expect(await page.evaluate(() => indexedDB.databases())).toEqual([])
  await page.reload()
  await expect(page.getByRole('heading', { name: 'Meadow' })).toBeVisible()
  await waitForAccount(page)
  await page.getByRole('link', { name: 'Edit' }).click()
  await page.getByRole('button', { name: 'Delete rabbit' }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Delete rabbit' }).click()
  await expectEmptyHerd(page)
  await page.reload()
  await expectEmptyHerd(page)
  await page.getByRole('link', { name: 'Add rabbit' }).click()
  await page.getByLabel('Name', { exact: true }).fill('Another rabbit')
  await page.getByRole('button', { name: 'Save' }).click()
  await expect(page.getByRole('heading', { name: 'Another rabbit' })).toBeVisible()
  expect(page.url()).not.toBe(record.href)
  await page.goto(record.href)
  await expect(page.getByText(/Record not found/)).toBeVisible()
})

test('import, review, search, and re-export Rabbit Register XML', async ({ page }) => {
  await signIn(page)
  const xml =
    '<ExportedData><Animals><Record><CID>17</CID><Name>Ruby</Name><Sex>Doe</Sex><Ear_Num>XR4</Ear_Num><DamKey>17</DamKey></Record></Animals><Journal><Record><ID>6</ID><TEXTENTRY>sample</TEXTENTRY></Record></Journal></ExportedData>'
  await page.getByRole('link', { name: 'Import file' }).click()
  await page
    .locator('input[type=file]:enabled')
    .setInputFiles({ name: 'sample.xml', mimeType: 'application/xml', buffer: Buffer.from(xml) })
  await expect(page.getByText(/flagged for review/)).toBeVisible()
  await page.getByRole('button', { name: 'Import', exact: true }).click()
  await page.getByRole('button', { name: 'Review', exact: true }).click()
  await page.getByLabel('Search records').fill('XR4')
  await page.getByRole('link', { name: /Ruby/ }).click()
  await expect(page.getByText('Circular ancestry')).toBeVisible()
  await page.getByRole('button', { name: 'Account' }).click()
  await page.getByRole('link', { name: 'Export database' }).click()
  await expect(page).toHaveURL('/export')
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await expect(page.getByText(/contacts and journal entries/)).toBeVisible()
  const response = await page.reload()
  expect(response?.headers()['cache-control']).toContain('no-store')
  expect(await response?.text()).toMatch(/<h1[^>]*>Export database<\/h1>/)
  const download = page.waitForEvent('download')
  await page.getByRole('button', { name: /Rabbit Register/ }).click()
  const stream = await (await download).createReadStream()
  const chunks = []
  for await (const chunk of stream) chunks.push(chunk)
  expect(Buffer.concat(chunks).toString()).toEqual(xml)
  await page.goBack()
  await expect(page.getByRole('heading', { name: 'Ruby' })).toBeVisible()
})

test('Account edits keep the draft when another tab saves first', async ({ page }) => {
  await signIn(page)
  await page.getByText('Add rabbit').click()
  await page.getByLabel('Name', { exact: true }).fill('Cloud')
  await page.getByText('Save', { exact: true }).click()
  await page.getByRole('heading', { name: 'Cloud' }).waitFor()
  await page.reload()
  await expect(page.getByRole('heading', { name: 'Cloud' })).toBeVisible()
  await waitForAccount(page)
  await page.getByText('Edit', { exact: true }).click()
  await expect(page.getByLabel('Name', { exact: true })).toHaveValue('Cloud')
  const other = await page.context().newPage()
  await other.goto(page.url())
  await expect(other.getByRole('button', { name: 'Save' })).toBeEnabled()
  await other.getByLabel('Name', { exact: true }).fill('Updated elsewhere')
  await other.getByRole('button', { name: 'Save' }).click()
  await expect(other.getByRole('heading', { name: 'Updated elsewhere' })).toBeVisible()
  await other.close()
  await page.getByLabel('Name', { exact: true }).fill('New name')
  await page.getByText('Save', { exact: true }).click()
  await expect(page.getByRole('alert')).toContainText('changed in another tab')
  await expect(page.getByLabel('Name', { exact: true })).toHaveValue('New name')
  await page.reload()
  await expect(page.getByRole('button', { name: 'Save' })).toBeEnabled()
  await expect(page.getByLabel('Name', { exact: true })).toHaveValue('Updated elsewhere')
})

test('saved judging stays visible when downloading the pedigree', async ({ page }) => {
  await signIn(page)
  await importTestHerd(page)
  await page.getByRole('link', { name: /Poppy/ }).click()
  const judging = page.getByRole('group', { name: 'Judging', exact: true })
  await expect(page.getByRole('link', { name: 'Pedigree' })).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'QR code' })).toHaveCount(0)
  await judging.locator('summary').click()
  await judging.getByRole('link', { name: 'Add judging details' }).click()
  await expect(page.getByLabel('Judge', { exact: true })).toBeVisible()
  await page.getByLabel('Judge', { exact: true }).fill('Finch')
  await page.getByLabel('Evaluation date').fill('2026-05-07')
  await page.getByLabel('Certified shearing date').fill('2026-02-01')
  await page.getByLabel('Comments').fill('Even wool')
  await page.getByLabel('Total', { exact: true }).fill('91')
  await page.getByRole('group', { name: 'IAGARB points' }).getByLabel('GW/AW').fill('420/380')
  await page.getByRole('button', { name: 'Save' }).click()
  await expect(page.getByRole('heading', { name: 'Poppy' })).toBeVisible()
  await page.reload()
  await waitForAccount(page)
  await expect(page.getByText('GW/AW')).toBeHidden()
  await expect(judging.getByText('Finch')).toBeHidden()
  await judging.locator('summary').click()
  await expect(judging.getByText('Finch')).toBeVisible()
  await expect(judging.getByText('Even wool')).toBeVisible()
  await expect(judging.getByText('91')).toBeVisible()
  await expect(judging.getByLabel('IAGARB points').getByText('420/380')).toBeVisible()
  await page.getByRole('button', { name: 'Export', exact: true }).click()
  const download = page.waitForEvent('download')
  await page.getByRole('button', { name: 'IAGARB PDF' }).click()
  expect((await download).suggestedFilename()).toContain('Poppy')
  await expect(judging.getByText('Finch')).toBeVisible()
})
