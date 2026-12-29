import assert from 'node:assert/strict'
import { test } from 'node:test'
import { runtime } from './runtime.js'

const local = 'http://localhost:5173'
const tailnet = 'https://dev.example.ts.net:5173'
const env = {
  NODE_ENV: 'development',
  APP_ORIGIN: local,
  DEV_TAILNET_ORIGIN: tailnet,
  DATABASE_URL: 'postgresql://localhost/rabbitry_dev',
  TURNSTILE_SITE_KEY: 'public',
  TURNSTILE_SECRET_KEY: 'private',
  GOOGLE_CLIENT_ID: 'test-client',
  GOOGLE_CLIENT_SECRET: 'test-secret',
}

function post(origin: string) {
  return {
    method: 'POST',
    headers: { origin },
    body: new URLSearchParams({ 'cf-turnstile-response': 'answer' }),
  }
}

test('development selects the configured Google callback, secure cookies and write origin by host', async (t) => {
  for (const site of [local, tailnet]) {
    const widget = t.mock.method(globalThis, 'fetch', async () =>
      Response.json({ success: true, hostname: new URL(site).hostname, action: 'login' }),
    )
    const headers = { host: new URL(site).host }
    const request = new Request(local + '/api/login', { headers })
    const app = runtime(request, env)
    const login = await app.api(new Request(request.url, post(site)))
    widget.mock.restore()
    assert.equal(login.status, 303)
    assert.equal(
      new URL(login.headers.get('location')!).searchParams.get('redirect_uri'),
      site + '/api/callback',
    )
    assert.equal(login.headers.get('set-cookie')!.includes('Secure'), site === tailnet)
    const logout = (origin: string) =>
      app.api(
        new Request(local + '/api/logout', { method: 'POST', headers: { ...headers, origin } }),
      )
    assert.equal((await logout(site)).status, 204)
    assert.equal((await logout(site === local ? tailnet : local)).status, 403)
  }
})

test('the optional tailnet origin must be exact and cannot override production', async (t) => {
  t.mock.method(globalThis, 'fetch', async () =>
    Response.json({ success: true, hostname: 'rabbitry.example', action: 'login' }),
  )
  const request = new Request(tailnet + '/api/login')
  for (const origin of ['https://example.org', 'http://mini.example.ts.net', tailnet + '/path']) {
    assert.throws(
      () => runtime(request, { ...env, DEV_TAILNET_ORIGIN: origin }),
      /DEV_TAILNET_ORIGIN/,
    )
  }
  const production = 'https://rabbitry.example'
  const login = await runtime(request, {
    ...env,
    NODE_ENV: 'production',
    APP_ORIGIN: production,
  }).api(new Request(request.url, post(production)))
  assert.equal(
    new URL(login.headers.get('location')!).searchParams.get('redirect_uri'),
    production + '/api/callback',
  )
})

test('Siteverify must confirm the action and configured hostname before OAuth', async (t) => {
  const request = new Request(local + '/api/login', post(local))
  const app = runtime(request, env)
  const valid = { success: true, action: 'login', hostname: 'localhost' }
  const fetch = t.mock.method(globalThis, 'fetch', async () => Response.json(valid))
  const page = await app.api(new Request(request.url))
  assert.doesNotMatch(await page.text(), /private|test-secret/)
  assert.equal(fetch.mock.callCount(), 0)
  const result = await app.api(request.clone())
  assert.equal(result.status, 303)
  const [url, init] = fetch.mock.calls[0].arguments
  assert.equal(url, 'https://challenges.cloudflare.com/turnstile/v0/siteverify')
  assert.equal(init?.method, 'POST')
  assert.equal(init?.redirect, 'error')
  assert.ok(init?.signal)
  assert.equal(String(init?.body), 'secret=private&response=answer')
  for (const response of [
    Response.json({ ...valid, hostname: 'other.example' }),
    Response.json({ ...valid, action: 'register' }),
    Response.json({ ...valid, success: 'true' }),
    Response.json({ success: false, 'error-codes': ['timeout-or-duplicate'] }),
    Response.json({ success: true }),
    Response.json(valid, { status: 500 }),
    new Response('invalid json'),
    null,
  ]) {
    fetch.mock.mockImplementation(async () => {
      if (!response) throw new Error('offline')
      return response
    })
    const rejected = await app.api(request.clone())
    assert.equal(rejected.status, 403)
    assert.equal(rejected.headers.get('set-cookie'), null)
    assert.equal(rejected.headers.get('location'), null)
    assert.doesNotMatch(await rejected.text(), /private|answer|test-secret/)
  }
})

test('missing keys disable sign-in and Cloudflare dummy keys are development only', async (t) => {
  const dummy = {
    TURNSTILE_SITE_KEY: '1x00000000000000000000AA',
    TURNSTILE_SECRET_KEY: '1x0000000000000000000000000000000AA',
  }
  const request = new Request(tailnet + '/api/login')
  const fetch = t.mock.method(globalThis, 'fetch', async () =>
    Response.json({ success: true, hostname: 'example.com' }),
  )
  for (const config of [
    { TURNSTILE_SITE_KEY: '' },
    { TURNSTILE_SECRET_KEY: ' ' },
    dummy,
    { TURNSTILE_SECRET_KEY: dummy.TURNSTILE_SECRET_KEY },
  ]) {
    const app = runtime(request, { ...env, APP_ORIGIN: tailnet, NODE_ENV: 'production', ...config })
    assert.equal((await app.initial(request)).session?.configured, false)
    assert.equal((await app.api(request)).status, 503)
    assert.equal((await app.api(new Request(request.url, post(tailnet)))).status, 503)
  }
  assert.equal(fetch.mock.callCount(), 0)
  const dev = runtime(request, { ...env, ...dummy })
  assert.equal((await dev.api(new Request(request.url, post(tailnet)))).status, 303)
})

test('the dedicated admin build requires its configured HTTPS admin host', async () => {
  const site = 'https://admin.rabbitry.example'
  const base = 'https://rabbitry.example'
  const enabled = async (admin: boolean, host = site, appOrigin = base) => {
    const request = new Request(host)
    const app = runtime(request, { ...env, NODE_ENV: 'production', APP_ORIGIN: appOrigin }, admin)
    return (await app.initial(request)).session?.configured
  }
  assert.equal(await enabled(true), true)
  assert.equal(await enabled(true, site, 'https://www.rabbitry.example'), true)
  assert.equal(await enabled(true, site, site), true)
  assert.equal(await enabled(false), false)
  assert.equal(await enabled(false, base), true)
  assert.equal(await enabled(true, 'https://admin.rabbitry.example.evil.test'), false)
  assert.equal(await enabled(true, base), false)
  assert.equal(await enabled(true, 'http://admin.localhost', 'http://admin.localhost'), false)
  assert.equal(await enabled(true, site, ''), false)
})

test('admin uses admin.<domain-name> for Turnstile, Google, and write origins', async (t) => {
  const base = 'https://example.co.uk'
  const site = 'https://admin.example.co.uk'
  const path = site + '/api/login'
  const app = runtime(new Request(path), { ...env, NODE_ENV: 'production', APP_ORIGIN: base }, true)
  const verify = t.mock.method(globalThis, 'fetch', async () =>
    Response.json({ success: true, hostname: 'example.co.uk', action: 'login' }),
  )
  assert.equal((await app.api(new Request(path, post(base)))).status, 403)
  assert.equal(verify.mock.callCount(), 0)
  assert.equal((await app.api(new Request(path, post(site)))).status, 403)
  verify.mock.mockImplementation(async () =>
    Response.json({ success: true, hostname: 'admin.example.co.uk', action: 'login' }),
  )
  const login = await app.api(new Request(path, post(site)))
  assert.equal(login.status, 303)
  const callback = new URL(login.headers.get('location')!).searchParams.get('redirect_uri')
  assert.equal(callback, site + '/api/callback')
})

test('an explicit admin origin allows only the dedicated production hostname', async (t) => {
  const base = 'https://rabbitry-five.vercel.app'
  const site = 'https://rabbitry-admin.vercel.app'
  const config = { ...env, NODE_ENV: 'production', APP_ORIGIN: base, ADMIN_ORIGIN: site }
  const path = site + '/api/login'
  t.mock.method(globalThis, 'fetch', async () =>
    Response.json({ success: true, hostname: new URL(site).hostname, action: 'login' }),
  )
  const app = runtime(new Request(path), config, true)
  const response = await app.api(new Request(path, post(site)))
  assert.equal(response.status, 303)
  assert.equal(
    new URL(response.headers.get('location')!).searchParams.get('redirect_uri'),
    site + '/api/callback',
  )
  for (const [host, origin] of [
    [base, site],
    [base, base],
    ['https://rabbitry-admin-preview.vercel.app', site],
    ['https://admin.rabbitry-five.vercel.app', site],
    [site, site + '/path'],
    ['http://admin.example.com', 'http://admin.example.com'],
  ]) {
    const request = new Request(host)
    const blocked = runtime(request, { ...config, ADMIN_ORIGIN: origin }, true)
    assert.equal((await blocked.initial(request)).session?.configured, false)
  }
})
