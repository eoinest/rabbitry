import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { Identity, store } from '@rabbitry/db'
import { createApp } from './app'

const origin = 'https://rabbitry.example'
const user = {
  ownerId: 'verified-subject',
  name: 'Finch',
  email: 'finch@example.com',
  picture: 'https://lh3.googleusercontent.com/a/finch',
}
const data = { rabbits: [], litters: [], wool: [] }
const login = {
  async begin(state: string) {
    return { url: 'https://accounts.example/?state=' + state, codeVerifier: 'proof' }
  },
  async finish(code: string, verifier: string) {
    assert.equal(verifier, 'proof')
    if (code !== 'test-code') throw new Error('Bad code')
    return user
  },
}

function start(configured = true) {
  const sessions = new Map<string, Identity>()
  let version = 0
  const mock: typeof store = {
    async signIn(key, identity) {
      sessions.set(key, identity)
    },
    async session(key) {
      return sessions.get(key) ?? null
    },
    async signOut(key) {
      sessions.delete(key)
    },
    async read(ownerId) {
      assert.equal(ownerId, user.ownerId)
      return version ? { data, version } : null
    },
    async save(ownerId, current) {
      assert.equal(ownerId, user.ownerId)
      if (current !== version) return false
      version++
      return true
    },
  }
  const app = createApp({ origin, login: configured ? login : null, store: mock })
  return {
    api: (path: string, init: RequestInit = {}) =>
      app.api(new Request(origin + '/api/' + path, init)),
    initial: (cookie = '') => app.initial(new Request(origin, { headers: { cookie } })),
  }
}

test('local mode never grants server access', async () => {
  const { api, initial } = start(false)
  assert.deepEqual((await initial()).snapshot, { version: 0, data })
  assert.deepEqual(await (await api('session')).json(), { configured: false, user: null })
  assert.equal((await api('herd')).status, 401)
  assert.equal((await api('login')).status, 503)
  const headers = { origin, 'content-type': 'application/json' }
  assert.equal((await api('herd', { method: 'PUT', headers, body: '{}' })).status, 401)
})

test('Google handshake, session ownership, conflict checks and logout', async () => {
  const { api, initial } = start()
  const begin = await api('login')
  const state = new URL(begin.headers.get('location')!).searchParams.get('state')
  const oauth = begin.headers.get('set-cookie')!.split(';')[0]
  const callback = (s: string, code = 'test-code') =>
    api('callback?code=' + code + '&state=' + s, { headers: { cookie: oauth } })
  assert.equal((await callback('wrong')).status, 400)
  assert.equal((await callback(state!, 'invalid')).status, 401)
  const done = await callback(state!)
  assert.equal(done.status, 302)
  const session = done.headers.getSetCookie().find((c) => c.startsWith('__Host-rabbitry-session='))!
  assert.match(session, /HttpOnly/)
  assert.match(session, /Secure/)
  const cookie = session.split(';')[0]
  const headers = { origin, cookie, 'content-type': 'application/json' }
  assert.deepEqual(await (await api('session', { headers })).json(), {
    configured: true,
    user: { name: user.name, email: user.email, picture: user.picture },
  })
  const put = (payload: unknown, source = origin) =>
    api('herd', {
      method: 'PUT',
      headers: { ...headers, origin: source },
      body: JSON.stringify(payload),
    })
  const payload = { data, version: 0, email: user.email, ownerId: 'ignored' }
  assert.deepEqual(await (await api('herd', { headers })).json(), {
    data: null,
    version: 0,
    email: user.email,
  })
  assert.equal((await put(payload, 'https://elsewhere.example')).status, 403)
  assert.equal((await put({ ...payload, data: {} })).status, 400)
  assert.equal((await put({ ...payload, data: { ...data, wool: [{}] } })).status, 400)
  assert.equal(
    (
      await api('herd', {
        method: 'PUT',
        headers: { ...headers, 'content-length': '10485761' },
        body: '{}',
      })
    ).status,
    413,
  )
  assert.equal((await put({ ...payload, email: 'changed@example.com' })).status, 409)
  assert.deepEqual(await (await put(payload)).json(), { version: 1 })
  assert.equal((await put(payload)).status, 409)
  assert.deepEqual(await (await api('herd', { headers })).json(), {
    data,
    version: 1,
    email: user.email,
  })
  assert.deepEqual(await initial(cookie), {
    session: {
      configured: true,
      user: { name: user.name, email: user.email, picture: user.picture },
    },
    snapshot: { version: 1, data },
  })
  assert.equal((await api('logout', { method: 'POST', headers })).status, 204)
  assert.equal((await api('herd', { headers })).status, 401)
})
