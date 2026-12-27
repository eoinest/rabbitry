import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { test } from 'node:test'
import { newAnimal, type Herd, type HerdData, type PedigreeContact } from '@rabbitry/core/model'
import type { Identity, store } from '@rabbitry/db'
import { createApp } from './app'

const origin = 'https://rabbitry.example'
const user = {
  ownerId: 'verified-subject',
  name: 'Finch',
  email: 'finch@example.com',
  picture: 'https://lh3.googleusercontent.com/a/finch',
}
// A printed URL must keep working across releases for the same Google subject.
const id = '5ea837713e61d9db035105e53d5a586b'
const data = { rabbits: [], litters: [], wool: [], breeders: [] }
const login = {
  async photo(picture: string) {
    assert.equal(picture, user.picture)
    return new Response('photo', { headers: { 'Content-Type': 'image/jpeg' } })
  },
  async begin(state: string) {
    return { url: 'https://accounts.example/?state=' + state, codeVerifier: 'proof' }
  },
  async finish(code: string, verifier: string) {
    assert.equal(verifier, 'proof')
    if (code === 'wrong-account') return { ...user, ownerId: 'other' }
    if (code !== 'test-code') throw new Error('Bad code')
    return user
  },
}

const emptyAccount = { version: 0, data: null, contact: null, imperial: false }
const defaultContact: PedigreeContact = {
  farmName: '',
  farmAddress: '',
  additionalAddresses: [],
  name: user.name,
  address: '',
  phone: '',
  version: 0,
}

function start(configured = true, seed?: HerdData) {
  const sessions = new Map<string, Identity>()
  let saved: Awaited<ReturnType<typeof store.read>> = seed
    ? { data: JSON.parse(JSON.stringify(seed)), version: 1, imperial: false, contact: null }
    : null
  const mock: typeof store = {
    async signIn(key, identity) {
      sessions.set(key, identity)
    },
    async setPicture(key, ownerId, picture) {
      const current = sessions.get(key)
      assert.equal(current?.ownerId, ownerId)
      if (current) sessions.set(key, { ...current, picture })
    },
    async session(key) {
      return sessions.get(key) ?? null
    },
    async signOut(key) {
      sessions.delete(key)
    },
    async read(ownerId) {
      assert.equal(ownerId, user.ownerId)
      return saved
    },
    async setImperial(ownerId, imperial) {
      assert.equal(ownerId, user.ownerId)
      saved = { ...(saved ?? emptyAccount), imperial }
    },
    async setContact(ownerId, contact) {
      assert.equal(ownerId, user.ownerId)
      if ((saved?.contact?.version ?? 0) !== contact.version) return false
      saved = { ...(saved ?? emptyAccount), contact: { ...contact, version: contact.version + 1 } }
      return true
    },
    async save(ownerId, current, next) {
      assert.equal(ownerId, user.ownerId)
      if (current !== (saved?.version ?? 0)) return false
      saved = {
        ...(saved ?? emptyAccount),
        version: current + 1,
        data: JSON.parse(JSON.stringify(next)),
      }
      return true
    },
  }
  const app = createApp({ origin, login: configured ? login : null, store: mock })
  return {
    api: (path: string, init: RequestInit = {}) =>
      app.api(new Request(origin + '/api/' + path, init)),
    initial: (cookie = '', headers = {}) =>
      app.initial(new Request(origin, { headers: { cookie, ...headers } })),
    saveUnits: app.saveUnits,
    saveContact: app.saveContact,
    sessions,
  }
}

test('missing sign-in configuration never grants server access', async () => {
  const { api, initial } = start(false)
  assert.equal((await initial()).snapshot, null)
  assert.deepEqual(await (await api('session')).json(), { configured: false, user: null })
  assert.equal((await api('herd')).status, 401)
  assert.equal((await api('account-photo')).status, 401)
  assert.equal((await api('login')).status, 503)
  const headers = { origin, 'content-type': 'application/json' }
  assert.equal((await api('herd', { method: 'PUT', headers, body: '{}' })).status, 401)
})

test('photo refresh preserves the session and only accepts the matching verified account', async () => {
  const document = { 'sec-fetch-dest': 'document' }
  for (const result of [
    'error=login_required',
    'code=invalid',
    'code=wrong-account',
    'code=test-code',
  ]) {
    const { api, initial, sessions } = start()
    const key = createHash('sha256').update('old-session').digest('hex')
    const session = '__Host-rabbitry-session=old-session'
    sessions.set(key, { ...user, picture: null })
    assert.equal((await initial(session)).photoRedirect, undefined)
    const { photoRedirect } = await initial(session, document)
    assert.ok(photoRedirect)
    const state = new URL(photoRedirect.href).searchParams.get('state')
    const cookies = photoRedirect.headers.getSetCookie().map((c) => c.split(';')[0])
    const headers = { cookie: [session, ...cookies].join('; ') }
    assert.equal((await api('callback?state=photo.wrong&code=test-code', { headers })).status, 400)
    const response = await api('callback?state=' + state + '&' + result, { headers })
    assert.equal(response.status, 302)
    assert.equal(response.headers.get('location'), '/')
    assert.doesNotMatch(response.headers.get('set-cookie')!, /rabbitry-session/)
    assert.equal(sessions.size, 1)
    const picture = result === 'code=test-code' ? user.picture : null
    assert.deepEqual(sessions.get(key), { ...user, picture })
    const next = await initial(headers.cookie, document)
    assert.equal(next.photoRedirect, undefined)
    assert.equal(next.session?.user?.picture, picture)
  }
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
  const photo = await api('account-photo?url=https://example.org/ignored', { headers })
  assert.equal(photo.status, 200)
  assert.equal(photo.headers.get('cache-control'), 'private, no-store')
  assert.equal(photo.headers.get('content-type'), 'image/jpeg')
  assert.equal(await photo.text(), 'photo')
  assert.deepEqual(await (await api('session', { headers })).json(), {
    configured: true,
    user: { id, name: user.name, email: user.email, picture: user.picture },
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
      user: { id, name: user.name, email: user.email, picture: user.picture },
    },
    snapshot: { version: 1, data, imperial: false, contact: defaultContact },
  })
  assert.equal((await api('logout', { method: 'POST', headers })).status, 204)
  assert.equal((await api('account-photo', { headers })).status, 401)
  assert.equal((await api('herd', { headers })).status, 401)
})

test('login remembers an app destination through OAuth and rejects outside redirects', async () => {
  const { api } = start()
  async function signIn(returnTo: string) {
    const begin = await api('login?' + new URLSearchParams({ returnTo }))
    const external = new URL(begin.headers.get('location')!)
    assert.deepEqual([...external.searchParams.keys()], ['state'])
    const cookie = begin.headers.get('set-cookie')!.split(';')[0]
    const done = await api('callback?code=test-code&state=' + external.searchParams.get('state'), {
      headers: { cookie },
    })
    assert.equal(done.status, 302)
    return done.headers.get('location')
  }

  for (const path of [
    '/' + id + '/ac32c20d-cc3c-4eb0-a8dc-dc61e9456262',
    '/' + id + '/rabbits/ac32c20d-cc3c-4eb0-a8dc-dc61e9456262/edit',
    '/wool/3/edit?q=12:30&filter=review#notes',
  ]) {
    assert.equal(await signIn(path), path)
  }
  for (const path of [
    'https://example.com',
    '//example.com',
    '/\\example.com',
    '/..//example.com',
    'javascript:alert(1)',
    '/api/login',
    '/api/callback',
    '/' + 'a'.repeat(4096),
  ]) {
    assert.equal(await signIn(path), '/')
  }
})

test('only the server assigns rabbit IDs and legacy replacement requests are rejected', async () => {
  const migrated = newAnimal('ac32c20d-cc3c-4eb0-a8dc-dc61e9456262')
  const { api, initial } = start(true, { ...data, rabbits: [migrated] })
  const begin = await api('login')
  const state = new URL(begin.headers.get('location')!).searchParams.get('state')
  const done = await api('callback?code=test-code&state=' + state, {
    headers: { cookie: begin.headers.get('set-cookie')!.split(';')[0] },
  })
  const cookie = done.headers
    .getSetCookie()
    .find((c) => c.startsWith('__Host-rabbitry-session='))!
    .split(';')[0]
  const put = (version: number, data: Herd, replace = false) =>
    api('herd', {
      method: 'PUT',
      headers: { cookie, origin, 'content-type': 'application/json' },
      body: JSON.stringify({ version, data, replace, email: user.email }),
    })
  const supplied = '3d892473-432a-427b-9a70-c4b47cf03965'
  const draft = { ...newAnimal(''), sireId: supplied, damId: migrated.id }
  const response = await put(1, {
    ...data,
    rabbits: [migrated, { ...newAnimal(supplied), damId: 'missing' }, draft],
  })
  assert.equal(response.status, 200)
  const saved = (await initial(cookie)).snapshot!.data
  const [dam, sire, kit] = saved.rabbits
  const uuid = /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/
  assert.deepEqual(dam, migrated)
  assert.match(sire.id, uuid)
  assert.notEqual(sire.id, supplied)
  assert.equal(sire.damId, 'missing')
  assert.match(kit.id, uuid)
  assert.equal(kit.id, (await response.json()).createdRabbitId)
  assert.equal(kit.sireId, sire.id)
  assert.equal(kit.damId, dam.id)
  assert.equal(dam.sireId, '')

  assert.equal((await put(2, data, true)).status, 400)
  assert.deepEqual((await initial(cookie)).snapshot!.data, saved)
  assert.equal((await put(2, { ...data, rabbits: [draft, draft] })).status, 400)
})

test('unit changes require the original signed-in account and leave herd versions alone', async () => {
  const { initial, sessions, saveUnits } = start(true, data)
  const cookie = '__Host-rabbitry-session=test'
  const update = (userId: string, source = origin) =>
    saveUnits(new Request(origin, { method: 'POST', headers: { cookie, origin: source } }), {
      userId,
      imperial: true,
    })
  assert.equal((await update(id)).status, 401)
  sessions.set(createHash('sha256').update('test').digest('hex'), user)
  assert.equal((await update(id, 'https://other.example')).status, 403)
  assert.equal((await update('wrong-account')).status, 409)
  assert.equal((await initial(cookie)).snapshot?.imperial, false)
  assert.deepEqual(await update(id), { status: 200, imperial: true })
  assert.deepEqual((await initial(cookie)).snapshot, {
    version: 1,
    data,
    imperial: true,
    contact: defaultContact,
  })
})

test('legacy herds gain stable local breeder links and writes reject invalid or missing breeders', async () => {
  const rabbit = { ...newAnimal('rabbit'), breeder: 'West Field', address: '32 West Avenue' }
  const { api, initial, sessions } = start(true, { rabbits: [rabbit], litters: [], wool: [] })
  const cookie = '__Host-rabbitry-session=test'
  sessions.set(createHash('sha256').update('test').digest('hex'), user)
  const herd = (await initial(cookie)).snapshot!.data
  const breeder = herd.breeders[0]
  assert.deepEqual(breeder, {
    id: herd.rabbits[0].breederId,
    name: rabbit.breeder,
    address: rabbit.address,
  })
  assert.deepEqual((await initial(cookie)).snapshot?.data, herd)
  const put = (breeders: unknown) =>
    api('herd', {
      method: 'PUT',
      headers: { cookie, origin, 'content-type': 'application/json' },
      body: JSON.stringify({ email: user.email, version: 1, data: { ...herd, breeders } }),
    })
  for (const invalid of [
    [],
    [breeder, breeder],
    [{ ...breeder, name: ' ' }],
    [{ ...breeder, address: null }],
    [{ ...breeder, id: 'unrelated' }],
  ])
    assert.equal((await put(invalid)).status, 400)
  assert.equal((await put([{ ...breeder, address: 'Updated' }])).status, 200)
  const saved = (await initial(cookie)).snapshot!
  assert.equal(saved.version, 2)
  assert.equal(saved.data.breeders[0].address, 'Updated')
  assert.equal(saved.data.rabbits[0].breederId, breeder.id)
})

test('pedigree contact saves are private, versioned separately and can be cleared', async () => {
  const { initial, sessions, saveContact, api } = start(true, data)
  const cookie = '__Host-rabbitry-session=test'
  const contact = {
    farmName: 'Pine Hill',
    farmAddress: '12 Farm Lane',
    additionalAddresses: ['PO Box 115'],
    name: 'A. Finch',
    address: '14 Pine St\nSalem, OR',
    phone: '503-555-0112',
    version: 0,
  }
  const update = (userId: string, source = origin, details = contact) =>
    saveContact(new Request(origin, { method: 'POST', headers: { cookie, origin: source } }), {
      ...details,
      userId,
    })
  assert.equal((await update(id)).status, 401)
  sessions.set(createHash('sha256').update('test').digest('hex'), user)
  assert.equal((await update(id, 'https://other.example')).status, 403)
  assert.equal((await update('wrong-account')).status, 409)
  assert.equal((await update(id)).status, 200)
  assert.equal((await update(id, origin, defaultContact)).status, 409)
  assert.deepEqual((await initial(cookie)).snapshot, {
    version: 1,
    data,
    imperial: false,
    contact: { ...contact, version: 1 },
  })
  assert.deepEqual(await (await api('herd', { headers: { cookie } })).json(), {
    version: 1,
    data,
    email: user.email,
  })
  const blank = { ...defaultContact, name: '', version: 1 }
  assert.equal((await update(id, origin, blank)).status, 200)
  assert.deepEqual((await initial(cookie)).snapshot?.contact, { ...blank, version: 2 })
})
