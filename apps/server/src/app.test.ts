import { adminClient, adminService } from './adminService'
import { testBucket } from '../test/bucket'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { test } from 'node:test'
import { newAnimal, type Herd, type HerdData, type PedigreeContact } from '@rabbitry/core/model'
import { testSessions } from '../test/sessions'
import type { store } from '@rabbitry/db'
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
function loginPost(token = 'verified', source = origin) {
  return {
    method: 'POST',
    headers: { origin: source },
    body: new URLSearchParams({ 'cf-turnstile-response': token }),
  }
}

const login = {
  cookieKey: 'test-key',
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

const emptyAccount = {
  version: 0,
  images: [],
  data: null,
  contact: null,
  imperial: { body: false, wool: false },
}
const defaultContact: PedigreeContact = {
  farmName: '',
  farmAddress: '',
  additionalAddresses: [],
  name: user.name,
  address: '',
  phone: '',
  version: 0,
}

function start(configured = true, seed?: HerdData, widget = true) {
  const { sessions, auth, accounts, visits } = testSessions()
  let saved: Awaited<ReturnType<typeof store.read>> = seed
    ? { ...emptyAccount, data: JSON.parse(JSON.stringify(seed)), version: 1 }
    : null
  const mock: typeof store = {
    ...auth,
    async read(ownerId) {
      assert.equal(ownerId, user.ownerId)
      return saved
    },
    async setImperial(ownerId, measurement, imperial) {
      assert.equal(ownerId, user.ownerId)
      const current = saved ?? emptyAccount
      saved = { ...current, imperial: { ...current.imperial, [measurement]: imperial } }
    },
    async setContact(ownerId, contact) {
      assert.equal(ownerId, user.ownerId)
      if ((saved?.contact?.version ?? 0) !== contact.version) return false
      saved = { ...(saved ?? emptyAccount), contact: { ...contact, version: contact.version + 1 } }
      return true
    },
    async hasImage(ownerId, id) {
      return ownerId === user.ownerId && !!saved?.images.some((image) => image.id === id)
    },
    async save(ownerId, current, next, images) {
      assert.equal(ownerId, user.ownerId)
      if (current !== (saved?.version ?? 0)) return false
      saved = {
        ...(saved ?? emptyAccount),
        version: current + 1,
        images,
        data: next ? JSON.parse(JSON.stringify(next)) : saved?.data,
      }
      return true
    },
  }
  const { bucket, files } = testBucket()
  const app = createApp({
    bucket,
    origin,
    login: configured ? login : null,
    store: mock,
    turnstile: widget ? { siteKey: 'public', verify: async (token) => token === 'verified' } : null,
  })
  return {
    api: (path: string, init: RequestInit = {}) =>
      app.api(new Request(origin + '/api/' + path, init)),
    initial: (cookie = '', headers = {}) =>
      app.initial(new Request(origin, { headers: { cookie, ...headers } })),
    changeImage: app.changeImage,
    bucket,
    files,
    saveUnits: app.saveUnits,
    saveContact: app.saveContact,
    sessions,
    accounts,
    visits,
    mock,
    app,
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

test('direct login only starts Google after a same-origin verified POST', async (t) => {
  const { api, sessions } = start()
  const begin = t.mock.method(login, 'begin')
  for (const method of ['GET', 'HEAD']) {
    const page = await api('login?cf-turnstile-response=verified', { method })
    assert.equal(page.status, 200)
    assert.equal(page.headers.get('location'), null)
    assert.equal(page.headers.get('set-cookie'), null)
    assert.match(page.headers.get('cache-control')!, /no-store/)
    const html = await page.text()
    assert.match(html, /data-sitekey="public" data-action="login"/)
    assert.doesNotMatch(html, /test-key/)
  }
  const duplicate = loginPost()
  duplicate.body.append('cf-turnstile-response', 'verified')
  for (const init of [
    loginPost(''),
    loginPost('invalid'),
    loginPost('x'.repeat(2049)),
    loginPost('x'.repeat(9000)),
    duplicate,
    loginPost('verified', 'https://other.example'),
    { ...loginPost(), headers: {} },
    { ...loginPost(), body: new URLSearchParams() },
    { ...loginPost(), body: 'cf-turnstile-response=verified' },
  ]) {
    const response = await api('login?cf-turnstile-response=verified', init)
    assert.ok(response.status >= 400)
    assert.equal(response.headers.get('location'), null)
    assert.equal(response.headers.get('set-cookie'), null)
  }
  assert.equal(begin.mock.callCount(), 0)
  const forged = await api('callback?state=fake&code=test-code', {
    headers: { cookie: '__Host-rabbitry-oauth=fake:proof:/' },
  })
  assert.equal(forged.status, 400)
  const valid = await api('login', loginPost())
  assert.equal(valid.status, 303)
  assert.equal(begin.mock.callCount(), 1)
  const state = new URL(valid.headers.get('location')!).searchParams.get('state')
  const cookie = valid.headers.get('set-cookie')!.split(';')[0]
  const callback = (cookie: string) =>
    api('callback?state=' + state + '&code=test-code', { headers: { cookie } })
  assert.equal((await callback(cookie + 'other')).status, 400)
  t.mock.method(Date, 'now', () => Number.MAX_SAFE_INTEGER)
  assert.equal((await callback(cookie)).status, 400)
  assert.equal(sessions.size, 0)
})

test('missing Turnstile configuration leaves existing sessions usable', async () => {
  const { api, initial, sessions } = start(true, undefined, false)
  sessions.set(createHash('sha256').update('existing').digest('hex'), user)
  const cookie = '__Host-rabbitry-session=existing'
  assert.equal((await initial(cookie)).session?.user?.id, id)
  assert.equal((await api('herd', { headers: { cookie } })).status, 200)
  assert.equal((await api('login', loginPost())).status, 503)
  assert.equal((await api('logout', { method: 'POST', headers: { origin, cookie } })).status, 204)
  assert.equal(sessions.size, 0)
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
  const begin = await api('login', loginPost())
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
    snapshot: {
      images: [],
      version: 1,
      data,
      imperial: { body: false, wool: false },
      contact: defaultContact,
    },
  })
  assert.equal((await api('logout', { method: 'POST', headers })).status, 204)
  assert.equal((await api('account-photo', { headers })).status, 401)
  assert.equal((await api('herd', { headers })).status, 401)
})

test('login remembers an app destination through OAuth and rejects outside redirects', async () => {
  const { api } = start()
  async function signIn(returnTo: string) {
    const begin = await api('login?' + new URLSearchParams({ returnTo }), loginPost())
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
  const begin = await api('login', loginPost())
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
      measurement: 'wool',
      imperial: true,
    })
  assert.equal((await update(id)).status, 401)
  sessions.set(createHash('sha256').update('test').digest('hex'), user)
  assert.equal((await update(id, 'https://other.example')).status, 403)
  assert.equal((await update('wrong-account')).status, 409)
  assert.deepEqual((await initial(cookie)).snapshot?.imperial, { body: false, wool: false })
  assert.deepEqual(await update(id), { status: 200, imperial: true })
  assert.deepEqual((await initial(cookie)).snapshot, {
    version: 1,
    data,
    images: [],
    imperial: { body: false, wool: true },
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
    images: [],
    imperial: { body: false, wool: false },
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

test('image writes check account, content, capacity and version before changing the gallery', async () => {
  const rabbit = newAnimal('first')
  const { changeImage, sessions, initial, files, api, bucket } = start(true, {
    ...data,
    rabbits: [rabbit, newAnimal('second')],
  })
  const cookie = '__Host-rabbitry-session=test'
  const png = Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=',
    'base64',
  )
  const image = new File([png], 'rabbit.png', { type: 'image/png' })
  const request = (source = origin) =>
    new Request(origin, { method: 'POST', headers: { cookie, origin: source } })
  const input = { userId: id, rabbitId: rabbit.id, change: image, version: 1 }
  assert.equal((await changeImage(request(), input)).status, 401)
  sessions.set(createHash('sha256').update('test').digest('hex'), user)
  assert.equal((await changeImage(request('https://other.example'), input)).status, 403)
  assert.equal((await changeImage(request(), { ...input, userId: 'someone else' })).status, 409)
  assert.equal((await changeImage(request(), { ...input, rabbitId: 'missing' })).status, 404)
  for (const invalid of [
    Buffer.from('<svg/>'),
    png.subarray(0, 12),
    Buffer.alloc(4 * 1024 * 1024 + 1),
  ]) {
    const change = new File([invalid], 'rabbit.png', { type: 'image/png' })
    assert.equal((await changeImage(request(), { ...input, change })).status, 400)
  }
  assert.equal(files.size, 0)
  for (let version = 1; version <= 15; version++) {
    assert.equal((await changeImage(request(), { ...input, version })).status, 200)
  }
  const last = await Promise.all(
    [16, 16].map((version) => changeImage(request(), { ...input, version })),
  )
  assert.deepEqual(last.map(({ status }) => status).sort(), [200, 409])
  assert.equal(files.size, 16)
  assert.equal((await changeImage(request(), { ...input, version: 17 })).status, 400)
  const first = (await initial(cookie)).snapshot!.images[0]
  assert.equal(
    (await changeImage(request(), { ...input, version: 17, rabbitId: 'second', change: first.id }))
      .status,
    404,
  )
  assert.equal(
    (await changeImage(request(), { ...input, version: 17, rabbitId: 'second' })).status,
    200,
  )
  assert.equal(
    (await changeImage(request(), { ...input, version: 18, rabbitId: null })).status,
    200,
  )
  bucket.put = async () => {
    throw new Error('Storage unavailable')
  }
  assert.equal(
    (await changeImage(request(), { ...input, version: 19, rabbitId: null })).status,
    502,
  )
  assert.equal(files.size, 18)
  const { images, version } = (await initial(cookie)).snapshot!
  assert.equal(version, 19)
  assert.equal(images.length, 18)
  assert.ok(images.every((image) => files.has(id + '/' + image.id + '.webp')))

  const save = await api('herd', {
    method: 'PUT',
    headers: { cookie, origin, 'content-type': 'application/json' },
    body: JSON.stringify({
      version,
      data: { ...data, rabbits: [newAnimal('second')] },
      email: user.email,
      images: [],
    }),
  })
  assert.equal(save.status, 200)
  assert.equal(files.size, 2)
  assert.deepEqual((await initial(cookie)).snapshot!.images, images.slice(16))
})

test('only an approved, live admin session can enter, use, and exit an account', async () => {
  const { mock, sessions, accounts, visits, app: main } = start()
  const adminOrigin = 'https://admin.rabbitry.example'
  const actor = { ...user, ownerId: 'operator', email: 'operator@example.org' }
  const hash = (input: string) => createHash('sha256').update(input).digest('hex')
  const admin = createApp({
    origin: adminOrigin,
    login: {
      ...login,
      async finish() {
        return actor
      },
    },
    adminEmailHash: hash(actor.email),
    turnstile: null,
    store: mock,
  })
  const request = (cookie: string, origin = adminOrigin) =>
    new Request(adminOrigin, {
      method: 'POST',
      headers: { cookie, origin },
    })
  const begin = await admin.api(new Request(adminOrigin + '/api/login'))
  assert.equal(begin.status, 303)
  const state = new URL(begin.headers.get('location')!).searchParams.get('state')
  const oauth = begin.headers.get('set-cookie')!.split(';')[0]
  const callback = await admin.api(
    new Request(adminOrigin + '/api/callback?code=test-code&state=' + state, {
      headers: { cookie: oauth },
    }),
  )
  const cookie = callback.headers
    .getSetCookie()
    .find((value) => value.startsWith('__Host-rabbitry-admin-session='))!
    .split(';')[0]
  accounts.set(id, user)
  const dashboard = request(cookie)
  assert.equal((await admin.initial(dashboard)).directory?.total, 2)
  assert.equal(await admin.directory(request(''), '', 0), null)
  assert.equal(await admin.switchAccount(request(''), id, true), null)
  assert.equal(await admin.switchAccount(request(cookie, origin), id, true), null)
  assert.equal(await admin.switchAccount(dashboard, '0'.repeat(32), true), null)
  assert.equal(await main.switchAccount(request(cookie, origin), id, true), null)
  assert.equal(await main.directory(request(cookie, origin), '', 0), null)
  assert.equal(
    (await admin.saveUnits(dashboard, { userId: id, measurement: 'body', imperial: true })).status,
    401,
  )
  const visit = (await admin.switchAccount(dashboard, id, true))!.split(';')[0]
  const acting = request(visit)
  assert.equal(await admin.directory(dashboard, '', 0), null)
  assert.equal(await admin.directory(acting, '', 0), null)
  assert.equal(await admin.switchAccount(acting, id, true), null)
  assert.equal(await admin.switchAccount(acting, '0'.repeat(32), false), null)
  assert.equal((await admin.initial(acting)).session?.user?.email, user.email)
  assert.equal((await admin.save(acting, { version: 0, data, email: user.email })).status, 409)
  const save = (req: Request, userId = id) =>
    admin.save(req, { version: 0, data, email: user.email, userId })
  assert.equal((await save(acting, '0'.repeat(32))).status, 409)
  assert.equal((await save(acting)).status, 200)
  const returned = request((await admin.switchAccount(acting, id, false))!.split(';')[0])
  assert.equal((await save(acting)).status, 401)
  assert.equal((await save(returned)).status, 401)
  assert.equal((await admin.initial(returned)).directory?.total, 2)
  const again = request((await admin.switchAccount(returned, id, true))!.split(';')[0])
  const [key, access] = Array.from(visits)[0]
  access.expiresAt = new Date(0)
  assert.equal((await save(again)).status, 401)
  assert.equal((await admin.initial(again)).snapshot, null)
  sessions.set(key, { ...actor, email: 'operator+alias@example.org' })
  assert.equal(await admin.directory(again, '', 0), null)
  assert.equal((await admin.initial(again)).session?.user, null)
})

test('the admin service checks the Google identity and shares settings, herd, and image storage', async (t) => {
  const { mock, bucket, accounts, files, sessions } = start()
  const site = 'https://admin.example.org'
  const key = 's'.repeat(48)
  const actor = { ...user, ownerId: 'operator', email: 'operator@example.org' }
  let profile = user
  const backend = createApp({
    origin: site,
    store: mock,
    bucket,
    turnstile: null,
    adminEmailHash: createHash('sha256').update(actor.email).digest('hex'),
    login: {
      ...login,
      async finish() {
        return profile
      },
    },
  })
  const client = adminClient(origin, key)
  t.mock.method(globalThis, 'fetch', async (url: string, init: RequestInit) => {
    assert.equal(url, origin + '/api/admin-service')
    const incoming = new Request(url, init)
    assert.doesNotMatch(incoming.headers.get('cookie') ?? '', /unrelated/)
    return adminService(incoming, site, key, backend)
  })
  async function loginAs() {
    const begin = await client.api(new Request(site + '/api/login'))
    const cookie = begin.headers.get('set-cookie')!.split(';')[0]
    const state = new URL(begin.headers.get('location')!).searchParams.get('state')
    return client.api(
      new Request(site + '/api/callback?state=' + state + '&code=test', { headers: { cookie } }),
    )
  }
  const request = (cookie: string) =>
    new Request(site, {
      method: 'POST',
      headers: { origin: site, cookie: cookie + '; unrelated=private' },
    })
  accounts.set(id, user)
  assert.equal((await loginAs()).status, 403)
  assert.equal(sessions.size, 0)
  profile = actor
  const loginResult = await loginAs()
  const cookie = loginResult.headers
    .getSetCookie()
    .find((c) => c.startsWith('__Host-rabbitry-admin-session='))!
    .split(';')[0]
  const dashboard = request(cookie)
  assert.equal((await client.directory(dashboard, user.email, 0))?.total, 1)
  const visit = (await client.switchAccount(dashboard, id, true))!.split(';')[0]
  const acting = request(visit)
  assert.equal((await client.initial(acting)).session?.user?.id, id)
  assert.equal(
    (await client.save(acting, { userId: id, data, email: user.email, version: 0 })).status,
    200,
  )
  assert.equal(
    (await client.saveUnits(acting, { userId: id, measurement: 'body', imperial: true })).status,
    200,
  )
  assert.equal((await client.saveContact(acting, { userId: id, ...defaultContact })).status, 200)
  const png = Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=',
    'base64',
  )
  const change = new File([png], 'logo.png', { type: 'image/png' })
  assert.equal(
    (await client.changeImage(acting, { userId: id, rabbitId: null, version: 1, change })).status,
    200,
  )
  const { snapshot } = await client.initial(acting)
  assert.equal(snapshot?.imperial.body, true)
  assert.equal(snapshot?.contact.version, 1)
  const imageId = snapshot!.images[0].id
  assert.ok(files.has(id + '/' + imageId + '.webp'))
  const image = await client.api(
    new Request(site + '/api/images/' + imageId, { headers: { cookie: visit } }),
  )
  assert.equal(image.headers.get('content-type'), 'image/webp')
  const returned = (await client.switchAccount(acting, id, false))!.split(';')[0]
  await client.logout(request(returned))
  assert.equal(sessions.size, 0)
})
