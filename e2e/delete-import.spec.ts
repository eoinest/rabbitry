import { readFile } from 'node:fs/promises'
import { test, expect } from '@playwright/test'
import { signIn } from './signIn'
import { importTestHerd, rabbitPath } from './importTestHerd'

test('adding a backup preserves old links and gives the imported pedigree its own UUIDs', async ({
  page,
}) => {
  await signIn(page)
  await importTestHerd(page)
  const poppy = page.getByRole('link', { name: /Poppy/ })
  const original = await poppy.getAttribute('href')
  const maple = await page.getByRole('link', { name: /Maple/ }).getAttribute('href')
  expect(original).toMatch(rabbitPath)
  const account = page.getByRole('button', { name: 'Account' })
  await account.click()
  await page.getByRole('link', { name: 'Export database' }).click()
  const downloading = page.waitForEvent('download')
  await page.getByRole('button', { name: /Full backup/ }).click()
  const backup = await downloading
  await account.click()
  await page.getByRole('link', { name: 'Import database' }).click()
  const main = page.getByRole('main')
  await main.locator('input[type=file]:enabled').setInputFiles({
    name: backup.suggestedFilename(),
    mimeType: 'application/json',
    buffer: await readFile(await backup.path()),
  })
  await expect(main.getByRole('heading', { name: 'Review import' })).toBeVisible()
  await expect(main).not.toContainText(original!.split('/')[2])
  await main.getByRole('button', { name: 'Add to herd' }).click()
  await expect(poppy).toHaveCount(2)
  await page.reload()
  await expect(poppy).toHaveCount(2)
  const copy = poppy.and(page.locator(`a:not([href="${original}"])`))
  await expect(copy).toHaveAttribute('href', rabbitPath)
  await copy.click()
  const dam = page.getByRole('link', { name: 'Maple · FL03', exact: true })
  await expect(dam).toHaveAttribute('href', rabbitPath)
  await expect(dam).not.toHaveAttribute('href', maple!)
  await expect(page.getByRole('link', { name: 'Ash · FL04', exact: true })).toBeVisible()
  await expect(page.getByRole('link', { name: 'Fern Lane' })).toBeVisible()
  await page.goto(original!)
  await expect(dam).toHaveAttribute('href', maple!)
  await page.goto('/litters')
  await expect(page.getByRole('link', { name: /Maple/ })).toHaveCount(2)
  await page.goto('/wool')
  await expect(page.getByRole('link', { name: /245/ })).toHaveCount(2)
  await page.goto('/breeders')
  await expect(page.getByRole('link', { name: /Fern Lane/ })).toHaveCount(1)
})

test('import is a private page that validates files before saving', async ({ page }) => {
  await signIn(page)
  await page.getByRole('link', { name: 'Import file' }).click()
  await expect(page).toHaveURL('/import')
  await expect(page.getByRole('dialog')).toHaveCount(0)
  const response = await page.reload()
  expect(response?.headers()['cache-control']).toContain('no-store')
  expect(await response?.text()).toMatch(/<h1[^>]*>Import database<\/h1>/)
  const input = page.locator('input[type=file]:enabled')
  await input.setInputFiles({
    name: 'bad.json',
    mimeType: 'application/json',
    buffer: Buffer.from('{}'),
  })
  await expect(page.getByRole('alert')).toContainText('Invalid RabbitTree backup')
  await expect(page.getByRole('button', { name: 'Import', exact: true })).toHaveCount(0)
  await input.setInputFiles({
    name: 'rabbits.csv',
    mimeType: 'text/csv',
    buffer: Buffer.from('Id,Name\n1,Indigo'),
  })
  await expect(page.getByRole('alert')).toHaveCount(0)
  await expect(page.getByText('1 rabbit · 0 litters · 0 wool records')).toBeVisible()
  await expect(page).toHaveURL('/import')
  await page.getByRole('button', { name: 'Import', exact: true }).click()
  await expect(page.getByRole('link', { name: /Indigo/ })).toBeVisible()
  await page.reload()
  await expect(page.getByRole('link', { name: /Indigo/ })).toBeVisible()
})

test('a stale import keeps the review and leaves the newer herd intact', async ({ page }) => {
  await signIn(page)
  await page.getByRole('link', { name: 'Import file' }).click()
  await page.locator('input[type=file]:enabled').setInputFiles({
    name: 'rabbits.csv',
    mimeType: 'text/csv',
    buffer: Buffer.from('Id,Name\n1,Indigo'),
  })
  await expect(page.getByRole('heading', { name: 'Review import' })).toBeVisible()
  const other = await page.context().newPage()
  await other.goto('/')
  await importTestHerd(other)
  await other.close()
  await page.getByRole('button', { name: 'Import', exact: true }).click()
  await expect(page.getByRole('alert')).toContainText('changed in another tab')
  await expect(page.getByText('rabbits.csv')).toBeVisible()
  await page.goto('/rabbits')
  await expect(page.getByRole('link', { name: /Poppy/ })).toBeVisible()
  await expect(page.getByRole('link', { name: /Indigo/ })).toHaveCount(0)
})

test('adding XML keeps every existing record without prompting for a backup', async ({ page }) => {
  await signIn(page)
  await importTestHerd(page)
  const readHerd = async () => (await (await page.request.get('/api/herd')).json()).data
  const before = await readHerd()
  await page.getByRole('button', { name: 'Account' }).click()
  await page.getByRole('link', { name: 'Import database' }).click()
  await expect(page).toHaveURL('/import')
  await expect(page.getByRole('dialog')).toHaveCount(0)
  const main = page.getByRole('main')
  await expect(
    main.getByRole('button', { name: /Full backup|Rabbit Register|Kintraks/ }),
  ).toHaveCount(0)
  await main.locator('input[type=file]:enabled').setInputFiles({
    name: 'new.xml',
    mimeType: 'application/xml',
    buffer: Buffer.from(
      '<ExportedData><Animals><Record><CID>1</CID><Name>Indigo</Name></Record></Animals></ExportedData>',
    ),
  })
  await expect(main).toContainText('Existing records stay unchanged.')
  await expect(main).not.toContainText(/back ?up|replace herd/i)
  await main.getByRole('button', { name: 'Add to herd' }).click()
  await expect(page.getByRole('link', { name: /Indigo/ })).toBeVisible()
  await page.reload()
  await expect(page.getByRole('link', { name: /Poppy/ })).toBeVisible()
  await expect(page.getByRole('link', { name: /Indigo/ })).toBeVisible()
  const after = await readHerd()
  expect(after.rabbits).toEqual([...before.rabbits, expect.objectContaining({ name: 'Indigo' })])
  expect(after.breeders).toEqual(before.breeders)
  expect(after.litters).toEqual(before.litters)
  expect(after.wool).toEqual(before.wool)
})

test('deleting the last imported rabbit leaves backup and unrelated XML available', async ({
  page,
}) => {
  await signIn(page)
  await page.getByRole('link', { name: 'Import file' }).click()
  const xml =
    '<ExportedData><Animals><Record><CID>12</CID><Name>Indigo</Name><Breed>English Angora</Breed></Record></Animals><Journal><Record><ID>1</ID><TEXTENTRY>Preserve this note</TEXTENTRY></Record></Journal></ExportedData>'
  await page
    .locator('input[type=file]:enabled')
    .setInputFiles({ name: 'example.xml', mimeType: 'application/xml', buffer: Buffer.from(xml) })
  await page.getByRole('button', { name: 'Import', exact: true }).click()
  await page.getByRole('link', { name: /Indigo/ }).click()
  await page.getByRole('link', { name: 'Edit', exact: true }).click()
  await page.getByRole('button', { name: /Delete rabbit/i }).click()
  await page
    .getByRole('dialog')
    .getByRole('button', { name: /Delete/i })
    .click()
  await expect(page.getByText('No records yet.')).toBeVisible()
  await page.reload()
  await page.getByRole('button', { name: 'Account' }).click()
  await page.getByRole('link', { name: 'Export database' }).click()
  const download = page.waitForEvent('download')
  await page.getByRole('button', { name: /Full backup/ }).click()
  const chunks = []
  for await (const chunk of await (await download).createReadStream()) chunks.push(chunk)
  const text = Buffer.concat(chunks).toString()
  expect(text).not.toContain('Indigo')
  expect(text).toContain('Preserve this note')
  const result = JSON.parse(text)
  expect(result.data.rabbits).toHaveLength(0)
})

test('removing a parent keeps the offspring, litter and wool records', async ({ page }) => {
  await signIn(page)
  await importTestHerd(page)
  await page.getByRole('link', { name: /Maple/ }).click()
  await page.getByRole('link', { name: 'Edit', exact: true }).click()
  await page.getByRole('button', { name: /Delete rabbit/i }).click()
  const modal = page.getByRole('dialog')
  await modal.getByRole('button', { name: /Cancel/ }).click()
  await expect(page.getByLabel('Name', { exact: true })).toHaveValue('Maple')
  await page.getByRole('button', { name: /Delete rabbit/i }).click()
  await modal.getByRole('button', { name: /Delete/i }).click()
  await page.getByRole('link', { name: /Poppy/ }).click()
  await expect(page.getByRole('link', { name: 'Maple' })).toHaveCount(0)
  await expect(page.getByRole('link', { name: 'Ash' })).toBeVisible()
  await page.getByRole('navigation').getByText('Litters').click()
  await expect(page.getByRole('link', { name: /Ash/ })).toBeVisible()
  await page.getByRole('navigation').getByText('Wool').click()
  await expect(page.getByRole('link', { name: /245/ })).toBeVisible()
})
