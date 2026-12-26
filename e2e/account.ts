import type { Page } from '@playwright/test'

// Keep each browser test independent of real Google accounts and their saved herds.
export async function mockAccount(page: Page) {
  const user = { name: 'Sample', email: 'sample@example.org', picture: null }
  const record = { version: 0, data: null as unknown, email: user.email }
  let signedIn = true
  await page.route('**/api/session', (route) =>
    route.fulfill({ json: { configured: true, user: signedIn ? user : null } }),
  )
  await page.route('**/api/logout', (route) => {
    signedIn = false
    return route.fulfill({ status: 204 })
  })
  await page.route('**/api/herd', (route) => {
    if (!signedIn) return route.fulfill({ status: 401 })
    if (route.request().method() === 'GET') return route.fulfill({ json: record })
    const { data, version, email } = route.request().postDataJSON()
    if (version !== record.version || email !== record.email) return route.fulfill({ status: 409 })
    record.data = data
    return route.fulfill({ json: { version: ++record.version } })
  })
  return record
}
