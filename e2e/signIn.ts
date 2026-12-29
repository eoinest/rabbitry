import { expect, test, type Page } from '@playwright/test'

export const widgetScript = 'https://challenges.cloudflare.com/turnstile/v0/api.js'

export async function mockWidget(page: Page) {
  await page.route(widgetScript, (route) =>
    route.fulfill({
      contentType: 'application/javascript',
      body: `const widget = document.querySelector('.cf-turnstile')
        if (widget.dataset.action === 'login' && widget.dataset.sitekey === 'isolated-widget')
          window[widget.dataset.callback]('isolated-token')`,
    }),
  )
}

export async function signIn(page: Page, url = '/api/login') {
  test.skip(!!process.env.RABBITRY_URL, 'Uses the isolated test login')
  await mockWidget(page)
  await page.goto(url, { waitUntil: 'commit' })
  await waitForAccount(page)
}

// The server renders the record before the client can handle interactions.
export async function waitForAccount(page: Page) {
  await expect(page.getByRole('button', { name: 'Account' })).toHaveAttribute(
    'aria-expanded',
    'false',
  )
}
