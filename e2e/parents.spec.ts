import { expect, test } from '@playwright/test'
import { importTestHerd, rabbitPath } from './importTestHerd'
import { signIn, waitForAccount } from './signIn'

test('choose a parent by tattoo or enter text, then replace and clear the values', async ({
  page,
}) => {
  await signIn(page)
  await importTestHerd(page)
  await page.getByRole('link', { name: 'Add rabbit' }).click()
  await page.getByLabel('Name', { exact: true }).fill('Iris')
  const sire = page.getByRole('combobox', { name: 'Sire' })
  const dam = page.getByRole('combobox', { name: 'Dam' })
  const save = page.getByRole('button', { name: 'Save' })
  const edit = page.getByRole('link', { name: 'Edit' })
  await sire.fill('fl04')
  await expect(page.getByRole('option', { name: /^Ash · FL04$/ })).toBeVisible()
  await sire.press('ArrowDown')
  await sire.press('Enter')
  await expect(sire).toHaveValue(/Ash/)
  await dam.fill("Hill Farm's Doe (unregistered)")
  await dam.press('Tab')
  await save.click()
  await expect(page.getByRole('heading', { name: 'Iris' })).toBeVisible()
  await page.reload()
  await waitForAccount(page)
  const parents = page.locator('dl')
  await expect(parents.getByRole('link', { name: 'Ash · FL04', exact: true })).toHaveAttribute(
    'href',
    rabbitPath,
  )
  await expect(parents.getByText("Hill Farm's Doe (unregistered)", { exact: true })).toBeVisible()

  await edit.click()
  await expect(dam).toHaveValue("Hill Farm's Doe (unregistered)")
  await sire.fill('Basil')
  await sire.press('Escape')
  await expect(sire).toHaveValue('Basil')
  await page.getByRole('button', { name: 'Show dam suggestions' }).click()
  await page.getByRole('option', { name: /Maple/ }).click()
  await save.click()
  await expect(parents.getByRole('link')).toHaveText(['Maple · FL03'])
  await expect(parents.getByText('Basil', { exact: true })).toBeVisible()
  await edit.click()
  await sire.clear()
  await dam.clear()
  await save.click()
  await expect(parents).toContainText('Sire—Dam—')
})

test('the first rabbit can have two parents outside the herd', async ({ page }) => {
  await signIn(page)
  await page.getByRole('link', { name: 'Add rabbit' }).click()
  await page.getByLabel('Name', { exact: true }).fill('Fern')
  await page.getByLabel('Sire', { exact: true }).fill('R12')
  await page.getByLabel('Dam', { exact: true }).fill('Acorn Farm / #5')
  await page.getByRole('button', { name: 'Save' }).click()
  await expect(page.getByRole('heading', { name: 'Fern' })).toBeVisible()
  await page.reload()
  await expect(page.locator('dl')).toContainText('R12')
  await expect(page.locator('dl')).toContainText('Acorn Farm / #5')
  await expect(page.locator('dl').getByRole('link')).toHaveCount(0)
})

test.describe('touch', () => {
  test.use({ viewport: { width: 320, height: 640 }, hasTouch: true, isMobile: true })

  test('suggest only eligible parents and keep typed text without a selection', async ({
    page,
  }) => {
    await signIn(page)
    await importTestHerd(page)
    await page.getByRole('link', { name: /Maple/ }).tap()
    await page.getByRole('link', { name: 'Edit' }).tap()
    await page.getByRole('combobox', { name: 'Dam' }).tap()
    const choices = page.getByRole('listbox').getByRole('option')
    await expect(choices).toHaveText([/Clover/])
    await choices.first().tap()
    const sire = page.getByRole('combobox', { name: 'Sire' })
    await sire.tap()
    await expect(choices).toHaveText([/Ash/, /Basil/])
    await expect(choices.last()).toBeInViewport({ ratio: 1 })
    await choices.getByText('Ash').tap()
    await expect(sire).toHaveValue(/Ash/)
    await sire.fill('Outside buck #7')
    await expect(page.getByRole('listbox')).toHaveCount(0)
    await page.getByRole('button', { name: 'Save' }).tap()
    await expect(page.locator('dl')).toContainText('Outside buck #7')
    const parents = page
      .locator('dl > div')
      .filter({ has: page.locator('dt', { hasText: /^(Sire|Dam)$/ }) })
    await expect(parents.getByRole('link')).toHaveText(['Clover · FL02'])
  })
})
