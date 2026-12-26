import assert from 'node:assert/strict'
import { once } from 'node:events'
import { createServer, request } from 'node:http'
import { test } from 'node:test'
import { store } from '@rabbitry/db'
import { developmentApp } from './runtime.js'

const localhost = 'http://localhost:5173'
const tailnet = 'https://dev.example.ts.net:5173'
const env = {
  APP_ORIGIN: localhost,
  DEV_TAILNET_ORIGIN: tailnet,
  DATABASE_URL: 'postgresql://localhost/rabbitry_dev',
  GOOGLE_CLIENT_ID: 'test-client',
  GOOGLE_CLIENT_SECRET: 'test-secret',
}

test('development login selects a configured callback and keeps writes on the same origin', async (t) => {
  const server = createServer(developmentApp(store, env)).listen(0, '127.0.0.1')
  t.after(() => {
    server.close()
  })
  await once(server, 'listening')
  const address = server.address()
  assert.ok(address && typeof address !== 'string')
  const { port } = address
  async function api(host: string, origin?: string) {
    const req = request({
      host: '127.0.0.1',
      port,
      path: origin ? '/api/logout' : '/api/login',
      method: origin ? 'POST' : 'GET',
      headers: { host: new URL(host).host, ...(origin && { origin }) },
    })
    const response = once(req, 'response')
    req.end()
    const [res] = await response
    res.resume()
    return res
  }
  for (const site of [localhost, tailnet]) {
    const login = await api(site)
    assert.equal(login.statusCode, 302)
    assert.equal(
      new URL(login.headers.location).searchParams.get('redirect_uri'),
      site + '/api/callback',
    )
    assert.equal(login.headers['set-cookie'][0].includes('Secure'), site === tailnet)
    assert.equal((await api(site, site)).statusCode, 204)
    assert.equal((await api(site, site === localhost ? tailnet : localhost)).statusCode, 403)
  }
  const unknown = await api('https://unknown.example')
  assert.equal(
    new URL(unknown.headers.location).searchParams.get('redirect_uri'),
    localhost + '/api/callback',
  )
})

test('the optional tailnet origin must be an exact HTTPS ts.net origin', () => {
  for (const origin of ['https://example.org', 'http://mini.example.ts.net', tailnet + '/path']) {
    assert.throws(
      () => developmentApp(store, { ...env, DEV_TAILNET_ORIGIN: origin }),
      /DEV_TAILNET_ORIGIN/,
    )
  }
})
