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
  GOOGLE_CLIENT_ID: 'test-client',
  GOOGLE_CLIENT_SECRET: 'test-secret',
}

test('development selects the configured Google callback, secure cookies and write origin by host', async () => {
  for (const site of [local, tailnet]) {
    const headers = { host: new URL(site).host }
    const request = new Request(local + '/api/login', { headers })
    const app = runtime(request, env)
    const login = await app.api(request)
    assert.equal(login.status, 302)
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

test('the optional tailnet origin must be exact and cannot override production', async () => {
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
  }).api(request)
  assert.equal(
    new URL(login.headers.get('location')!).searchParams.get('redirect_uri'),
    production + '/api/callback',
  )
})
