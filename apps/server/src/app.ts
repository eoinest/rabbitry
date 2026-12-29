import { createHash, createHmac, randomBytes, randomUUID, timingSafeEqual } from 'node:crypto'
import { parse, serialize } from 'cookie'
import {
  emptyHerd,
  maxRabbitPhotos,
  isHerd,
  remapRabbitIds,
  linkBreeders,
  type Herd,
  type HerdData,
  type ImperialUnits,
  type PedigreeContact,
} from '@rabbitry/core/model'
import { linkOffspring } from '@rabbitry/core/parentMatches'
import type { store as database, Identity } from '@rabbitry/db'
import { prepareImage, type ImageBucket } from './images.js'
import type { googleLogin } from './google.js'
import { challenge, type Turnstile } from './turnstile.js'

interface Config {
  adminEmailHash?: string
  adminCallbackOrigin?: string
  turnstile: Turnstile | null
  origin: string
  login: ReturnType<typeof googleLogin> | null
  store: typeof database
  bucket?: ImageBucket | null
}

const random = () => randomBytes(32).toString('base64url')
const digest = (token: string) => createHash('sha256').update(token).digest('hex')
const lifetime = 60 * 60 * 24 * 14
const limit = 10 * 1024 * 1024
const tooLarge = Symbol('too large')

async function readBytes(req: Request | Response, limit: number) {
  if (!req.body) return null
  if (Number(req.headers.get('content-length')) > limit) return tooLarge
  const reader = req.body.getReader()
  const chunks: Uint8Array[] = []
  let size = 0
  while (true) {
    const { done, value } = await reader.read()
    if (done) break
    size += value.length
    if (size > limit) {
      await reader.cancel()
      return tooLarge
    }
    chunks.push(value)
  }
  return Buffer.concat(chunks)
}

async function readBody(req: Request) {
  if (!req.headers.get('content-type')?.startsWith('application/json')) return null
  const bytes = await readBytes(req, limit)
  if (!bytes || bytes === tooLarge) return bytes
  try {
    return JSON.parse(bytes.toString('utf8'))
  } catch {
    return null
  }
}

// A submitted key can identify an existing rabbit in this account or link imported
// rows to one another. Only the server assigns new rabbit IDs.
function assignRabbitIds(data: Herd, previous: HerdData) {
  const existing = new Map(previous.rabbits.map((r) => [r.id, r]))
  const ids = new Map<string, string>()
  const rabbits = data.rabbits.map((rabbit) => {
    const saved = existing.get(rabbit.id)
    if (saved) return { ...rabbit, xmlId: saved.xmlId }
    ids.set(rabbit.id, randomUUID())
    const xmlId = data.originalXml && rabbit.id ? rabbit.xmlId || rabbit.id : undefined
    return { ...rabbit, xmlId }
  })
  const herd = remapRabbitIds({ ...data, rabbits }, ids)
  return { herd, createdRabbitId: ids.get('') }
}

export function createApp({
  origin,
  login,
  store,
  turnstile,
  bucket,
  adminEmailHash,
  adminCallbackOrigin,
}: Config) {
  const admin = adminEmailHash !== undefined
  const loginEnabled = !!login && (admin || !!turnstile)
  const approved = (user: Identity) => digest(user.email.toLowerCase()) === adminEmailHash
  const sessionLifetime = admin ? 3600 : lifetime
  const sessionHash = (token: string) =>
    admin ? 'admin:' + digest(origin + ':' + token) : digest(token)
  const signLogin = (key: string, proof: string) =>
    createHmac('sha256', key)
      .update(`rabbitry:login:${origin}:${admin ? 'admin' : turnstile?.siteKey}:${proof}`)
      .digest()
  const secure = origin.startsWith('https://')
  const prefix = (secure ? '__Host-rabbitry-' : 'rabbitry-') + (admin ? 'admin-' : '')
  const cookie = (key: string, value: string, maxAge: number) =>
    serialize(prefix + key, value, { httpOnly: true, sameSite: 'lax', path: '/', secure, maxAge })
  const get = (req: Request, key: string) => parse(req.headers.get('cookie') || '')[prefix + key]
  async function principal(req: Request) {
    const token = get(req, 'session')
    if (!login || !token) return null
    const hash = sessionHash(token)
    const actor = await store.session(hash)
    if (!actor || (admin && !approved(actor))) return null
    const access = admin ? await store.access(hash, actor.ownerId) : null
    return { hash, actor, access, user: admin ? (access?.target ?? null) : actor }
  }
  async function identity(req: Request) {
    return (await principal(req))?.user ?? null
  }
  const accountId = (user: Identity) => digest('rabbitry:user:' + user.ownerId).slice(0, 32)
  const session = (user: Identity | null) => ({
    configured: loginEnabled,
    ...(admin && { admin: true }),
    user: user && {
      // A stable URL identifier, never a credential or a database lookup supplied by the client.
      id: accountId(user),
      name: user.name,
      email: user.email,
      picture: user.picture,
    },
  })

  const pageSize = 30
  async function accounts(query: string, page: number) {
    const result = await store.directory(query, page * pageSize, pageSize)
    return {
      total: result.total,
      accounts: result.accounts.map((row) => ({
        ...row,
        updatedAt: row.updatedAt?.getTime() ?? null,
      })),
    }
  }
  async function directory(req: Request, query: string, page: number) {
    if (!admin || req.headers.get('origin') !== origin) return null
    const auth = await principal(req)
    if (!auth || auth.access) return null
    return accounts(query, page)
  }

  async function switchAccount(req: Request, id: string, enter: boolean) {
    if (!admin || req.headers.get('origin') !== origin) return null
    const auth = await principal(req)
    if (!auth || !/^[a-f0-9]{32}$/.test(id)) return null
    // A stale tab must never enter a second account or end a different visit.
    if (enter ? auth.access : !auth.access || accountId(auth.access.target) !== id) return null
    const next = random()
    const changed = await store.switchAccount(
      auth.hash,
      sessionHash(next),
      auth.actor.ownerId,
      enter ? id : null,
    )
    return changed ? cookie('session', next, sessionLifetime) : null
  }

  async function initial(req: Request) {
    const auth = await principal(req)
    if (admin && auth && !auth.access) {
      return {
        session: session(auth.actor),
        snapshot: null,
        directory: await accounts('', 0),
        pageSize,
      }
    }
    const user = auth?.user
    if (!user) return { session: session(null), snapshot: null }
    // Sessions created before photos were stored have no Google access token.
    // Try once on a full navigation, never while revalidating an open editor.
    if (
      !admin &&
      login &&
      !user.picture &&
      !get(req, 'photo-checked') &&
      req.method === 'GET' &&
      req.headers.get('sec-fetch-dest') === 'document'
    ) {
      const { pathname, search } = new URL(req.url)
      const target = returnPath(pathname + search)
      if (target === pathname + search) {
        const state = 'photo.' + random()
        const { url, codeVerifier } = await login.begin(state, user.ownerId)
        const headers = new Headers({
          'Cache-Control': 'private, no-store',
          'Referrer-Policy': 'no-referrer',
        })
        headers.append('Set-Cookie', cookie('photo-checked', '1', lifetime))
        headers.append(
          'Set-Cookie',
          cookie('photo-oauth', [state, codeVerifier, target].join(':'), 600),
        )
        return { photoRedirect: { href: url, headers } }
      }
    }
    const herd = await store.read(user.ownerId)
    const data = herd?.data ?? emptyHerd()
    if (!isHerd(data)) throw new Error('Invalid saved herd')
    return {
      session: session(user),
      ...(auth.access && { impersonatingUntil: auth.access.expiresAt.getTime() }),
      snapshot: {
        version: herd?.version ?? 0,
        data: linkBreeders(data),
        images: herd?.images ?? [],
        imperial: herd?.imperial ?? { body: false, wool: false },
        contact: herd?.contact ?? {
          farmName: '',
          farmAddress: '',
          additionalAddresses: [],
          name: user.name === user.email ? '' : user.name,
          address: '',
          phone: '',
          version: 0,
        },
      },
    }
  }

  async function writeAccount(req: Request, userId: string) {
    if (req.headers.get('origin') !== origin) return { status: 403, error: 'Unexpected origin.' }
    const user = await identity(req)
    if (!user) return { status: 401, error: 'Your session expired. Sign in again.' }
    if (userId !== accountId(user))
      return { status: 409, error: 'Your account changed. Reload before saving again.' }
    return { user }
  }

  async function saveContact(req: Request, input: PedigreeContact & { userId: string }) {
    const account = await writeAccount(req, input.userId)
    if (!account.user) return { status: account.status, error: account.error }
    const saved = await store.setContact(account.user.ownerId, {
      farmName: input.farmName.trim(),
      farmAddress: input.farmAddress.trim(),
      additionalAddresses: input.additionalAddresses
        .map((address) => address.trim())
        .filter(Boolean),
      name: input.name.trim(),
      address: input.address.trim(),
      phone: input.phone.trim(),
      version: input.version,
    })
    if (!saved)
      return {
        status: 409,
        error: 'Your contact details changed in another tab. Reload before saving again.',
      }
    return { status: 200 }
  }

  async function saveUnits(
    req: Request,
    input: { userId: string; measurement: keyof ImperialUnits; imperial: boolean },
  ) {
    const account = await writeAccount(req, input.userId)
    if (!account.user) return { status: account.status, error: account.error }
    await store.setImperial(account.user.ownerId, input.measurement, input.imperial)
    return { status: 200, imperial: input.imperial }
  }

  const conflict = {
    status: 409,
    error: 'This herd changed in another tab. Reload before saving again.',
  }
  const imageKey = (user: Identity, id: string) => accountId(user) + '/' + id + '.webp'

  async function discard(user: Identity, id: string) {
    // A failed cleanup must never undo or report a conflict for an already committed write.
    const key = imageKey(user, id)
    try {
      if (!bucket) throw new Error('Missing bucket')
      await bucket.remove(key)
    } catch {
      console.error('Could not remove unused R2 object', key)
    }
  }

  async function changeImage(
    req: Request,
    input: {
      userId: string
      version: number
      rabbitId: string | null
      change: File | string
    },
  ) {
    const { version, rabbitId, change } = input
    const { user, status, error } = await writeAccount(req, input.userId)
    if (!user) return { status, error }
    if (!bucket) return { status: 503, error: 'Image storage is unavailable.' }
    const current = await store.read(user.ownerId)
    if (version !== (current?.version ?? 0)) return conflict
    const herd = current?.data ?? emptyHerd()
    if (!isHerd(herd)) throw new Error('Invalid saved herd')
    if (rabbitId !== null && !herd.rabbits.some((rabbit) => rabbit.id === rabbitId))
      return { status: 404, error: 'Rabbit not found.' }

    const images = current?.images ?? []
    const existing = images.filter((image) => image.rabbitId === rabbitId)
    const removing = typeof change === 'string'
    const removed = removing
      ? existing.filter((image) => image.id === change)
      : rabbitId
        ? []
        : existing
    if (removing && !removed.length) return { status: 404, error: 'Image not found.' }
    const next = images.filter((image) => !removed.includes(image))
    let uploaded: string | undefined
    if (!removing) {
      if (rabbitId && existing.length >= maxRabbitPhotos)
        return { status: 400, error: `A rabbit can have up to ${maxRabbitPhotos} photos.` }
      const bytes = await prepareImage(change, rabbitId === null)
      if (!bytes) return { status: 400, error: 'Choose a valid JPEG, PNG, or WebP image.' }
      uploaded = randomUUID()
      try {
        await bucket.put(imageKey(user, uploaded), bytes)
      } catch {
        // A timed-out PUT may have reached the bucket.
        await discard(user, uploaded)
        return { status: 502, error: 'Could not upload the image. Try again.' }
      }
      next.push({ id: uploaded, rabbitId })
    }

    // A logo may be the first write, before the user has created a rabbit.
    const initial = version === 0 ? JSON.parse(JSON.stringify(emptyHerd())) : undefined
    try {
      if (!(await store.save(user.ownerId, version, initial, next))) {
        if (uploaded) await discard(user, uploaded)
        return conflict
      }
    } catch (error) {
      // A disconnected database may have committed the write. Only delete a confirmed orphan.
      if (uploaded && !(await store.hasImage(user.ownerId, uploaded))) await discard(user, uploaded)
      throw error
    }
    await Promise.all(removed.map(({ id }) => discard(user, id)))
    return { status: 200, version: version + 1 }
  }

  async function save(req: Request, payload: unknown) {
    if (req.headers.get('origin') !== origin) return { status: 403, error: 'Unexpected origin.' }
    const user = await identity(req)
    if (!user) return { status: 401, error: 'Your session expired. Sign in again.' }
    const serialized = JSON.stringify(payload ?? null)
    if (payload === tooLarge || !serialized || Buffer.byteLength(serialized) > limit)
      return { status: 413, error: 'This file is too large for cloud storage.' }
    if (
      !payload ||
      typeof payload !== 'object' ||
      !('email' in payload) ||
      !('version' in payload) ||
      !('data' in payload) ||
      !isHerd(payload.data, { allowDraft: true }) ||
      // Reject imports from older clients that submit only the replacement herd.
      ('replace' in payload && payload.replace !== false) ||
      typeof payload.version !== 'number' ||
      !Number.isSafeInteger(payload.version) ||
      payload.version < 0 ||
      payload.version >= 2147483647
    )
      return { status: 400, error: 'Invalid herd or version.' }
    const { email, version } = payload
    if (
      (admin && !('userId' in payload)) ||
      ('userId' in payload && payload.userId !== accountId(user))
    )
      return { status: 409, error: 'Your account changed. Reload before saving again.' }
    if (email !== user.email) return conflict
    const current = version ? await store.read(user.ownerId) : null
    if (current && current.version !== version) return conflict
    const previous = current?.data ?? emptyHerd()
    if (!isHerd(previous)) throw new Error('Invalid saved herd')

    const { herd, createdRabbitId } = assignRabbitIds(linkBreeders(payload.data), previous)
    if ('parentLinks' in payload && payload.parentLinks !== undefined) {
      const links = payload.parentLinks
      if (
        !links ||
        typeof links !== 'object' ||
        !('parentId' in links) ||
        typeof links.parentId !== 'string' ||
        !('childIds' in links) ||
        !Array.isArray(links.childIds) ||
        !links.childIds.every((id) => typeof id === 'string')
      )
        return { status: 400, error: 'Invalid parent links.' }
      const rabbits = linkOffspring(
        herd.rabbits,
        links.parentId || createdRabbitId || '',
        links.childIds,
      )
      if (!rabbits) return { status: 400, error: 'Check the selected offspring and try again.' }
      herd.rabbits = rabbits
    }
    if ('highestDeletedRabbitId' in herd) delete herd.highestDeletedRabbitId
    const snapshot = JSON.stringify(herd)
    if (Buffer.byteLength(snapshot) > limit)
      return { status: 413, error: 'This file is too large for cloud storage.' }
    const ids = new Set(herd.rabbits.map((rabbit) => rabbit.id))
    const images = current?.images ?? []
    const keep = images.filter(({ rabbitId }) => rabbitId === null || ids.has(rabbitId))
    if (!(await store.save(user.ownerId, version, JSON.parse(snapshot), keep))) return conflict
    const removed = images.filter(({ rabbitId }) => rabbitId !== null && !ids.has(rabbitId))
    await Promise.all(removed.map(({ id }) => discard(user, id)))
    return { status: 200, version: version + 1, createdRabbitId }
  }

  async function logout(req: Request) {
    if (req.headers.get('origin') !== origin) throw new Error('Unexpected origin.')
    const token = get(req, 'session')
    if (token && login) await store.signOut(sessionHash(token), admin)
    return cookie('session', '', 0)
  }

  // Keep the return path inside the short-lived OAuth cookie, out of Google's URL.
  function returnPath(value: string | null) {
    if (
      !value?.startsWith('/') ||
      value.startsWith('//') ||
      value.includes('\\') ||
      /[\r\n\t]/.test(value)
    )
      return '/'
    const url = new URL(value, origin)
    if (url.origin !== origin || url.pathname.startsWith('//') || url.pathname.startsWith('/api/'))
      return '/'
    const path = url.pathname + url.search + url.hash
    return encodeURIComponent(path).length <= 3200 ? path : '/'
  }

  async function handle(req: Request, headers: Headers) {
    const { pathname, searchParams } = new URL(req.url)
    const method = req.method === 'HEAD' ? 'GET' : req.method
    const json = (body: unknown, status = 200) => Response.json(body, { status, headers })
    const redirect = (location: string, status = 302) => {
      headers.set('Location', location)
      return new Response(null, { status, headers })
    }
    if (method !== 'GET' && req.headers.get('origin') !== origin)
      return json({ error: 'Unexpected origin.' }, 403)

    if (pathname === '/api/session' && method === 'GET') {
      const auth = await principal(req)
      return json(session(auth?.user ?? auth?.actor ?? null))
    }
    const image = /^\/api\/images\/([a-f0-9-]{36})$/.exec(pathname)
    if (image && method === 'GET') {
      const user = await identity(req)
      if (!user) return new Response(null, { status: 401, headers })
      if (!(await store.hasImage(user.ownerId, image[1])))
        return new Response(null, { status: 404, headers })
      if (!bucket) return new Response(null, { status: 503, headers })
      const file = await bucket.get(imageKey(user, image[1]))
      if (!file.ok) return new Response(null, { status: file.status === 404 ? 404 : 502, headers })
      headers.set('Content-Type', 'image/webp')
      headers.set('X-Content-Type-Options', 'nosniff')
      headers.set('Cross-Origin-Resource-Policy', 'same-origin')
      headers.set('Cache-Control', 'private, no-store')
      return new Response(file.body, { headers })
    }
    if (pathname === '/api/account-photo' && method === 'GET') {
      const user = await identity(req)
      if (!user || !login) return new Response(null, { status: 401, headers })
      const photo = user.picture && (await login.photo(user.picture))
      if (!photo || !photo.ok) return new Response(null, { status: 404, headers })
      const type = photo.headers.get('content-type')?.split(';')[0].trim().toLowerCase()
      if (
        !type ||
        !['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/avif'].includes(type)
      )
        return new Response(null, { status: 415, headers })
      const bytes = await readBytes(photo, 512 * 1024)
      if (!bytes || bytes === tooLarge) return new Response(null, { status: 502, headers })
      headers.set('Content-Type', type)
      headers.set('X-Content-Type-Options', 'nosniff')
      headers.set('Cross-Origin-Resource-Policy', 'same-origin')
      headers.set('Cache-Control', 'private, no-store')
      return new Response(bytes, { headers })
    }
    if (pathname === '/api/login' && (method === 'GET' || method === 'POST')) {
      if (!loginEnabled || !login)
        return new Response('Google sign-in is unavailable.', { status: 503, headers })
      if (!admin && turnstile) {
        const page = (status: number) => {
          headers.set('Content-Type', 'text/html; charset=utf-8')
          // Preserve Origin on the form POST and suppress cross-origin Referer headers.
          headers.set('Referrer-Policy', 'same-origin')
          headers.set('X-Frame-Options', 'DENY')
          return new Response(challenge(turnstile.siteKey, status !== 200), { status, headers })
        }
        if (method === 'GET') return page(200)
        const type = req.headers.get('content-type')?.split(';')[0].trim().toLowerCase()
        if (type !== 'application/x-www-form-urlencoded') return page(415)
        const body = await readBytes(req, 8192)
        if (!body || body === tooLarge) return page(400)
        const tokens = new URLSearchParams(body.toString('utf8')).getAll('cf-turnstile-response')
        const [token] = tokens
        if (tokens.length !== 1 || !token?.trim() || token.length > 2048) return page(400)
        if (!(await turnstile.verify(token))) return page(403)
      }
      const state = (admin ? 'admin.' : '') + random()
      const { url, codeVerifier } = await login.begin(state)
      const target = returnPath(searchParams.get('returnTo'))
      // The signed proof binds the flow to its site, state, PKCE verifier, and expiry.
      const proof = [Date.now() + 600_000, state, codeVerifier, target].join(':')
      const signature = signLogin(login.cookieKey, proof).toString('base64url')
      headers.append('Set-Cookie', cookie('oauth', signature + ':' + proof, 600))
      return redirect(url, 303)
    }
    if (pathname === '/api/callback' && method === 'GET') {
      // Google returns to its registered public callback. For an admin flow, relay
      // only the authorization response to the fixed dashboard host. The admin
      // cookie, signed state, PKCE exchange, and allowlist are checked there.
      const returnedState = searchParams.get('state')
      if (
        !admin &&
        adminCallbackOrigin &&
        returnedState &&
        /^admin\.[\w-]{43}$/.test(returnedState)
      ) {
        const destination = new URL('/api/callback', adminCallbackOrigin)
        destination.searchParams.set('state', returnedState)
        const code = searchParams.get('code')
        if (code) destination.searchParams.set('code', code)
        return redirect(destination.href, 303)
      }
      const photoCheck = searchParams.get('state')?.startsWith('photo.')
      if (admin && photoCheck) return new Response(null, { status: 403, headers })
      const key = photoCheck ? 'photo-oauth' : 'oauth'
      const fields = (get(req, key) || '').split(':')
      if (!photoCheck) {
        const signature = Buffer.from(fields.shift() || '', 'base64url')
        const expected = login && loginEnabled && signLogin(login.cookieKey, fields.join(':'))
        const expires = Number(fields.shift())
        if (
          !expected ||
          signature.length !== expected.length ||
          !timingSafeEqual(signature, expected) ||
          !(expires > Date.now())
        )
          return new Response('Sign-in expired. Return to RabbitTree and try again.', {
            status: 400,
            headers,
          })
      }
      const [state, verifier, ...target] = fields
      const code = searchParams.get('code') || ''
      if (
        !login ||
        !state ||
        !verifier ||
        searchParams.get('state') !== state ||
        (!photoCheck && !code)
      )
        return new Response('Sign-in stopped. Return to RabbitTree and try again.', {
          status: 400,
          headers,
        })
      headers.append('Set-Cookie', cookie(key, '', 0))
      const destination = returnPath(target.join(':'))
      if (photoCheck) {
        // A silent check must never sign in, switch accounts or extend the session.
        const token = get(req, 'session')
        const user = await identity(req)
        if (code && token && user && !user.picture) {
          const profile = await login.finish(code, verifier).catch(() => null)
          if (profile?.ownerId === user.ownerId && profile.picture)
            await store.setPicture(digest(token), user.ownerId, profile.picture)
        }
        return redirect(destination)
      }
      let user: Identity
      try {
        user = await login.finish(code, verifier)
      } catch {
        return new Response('Google sign-in failed. Return to RabbitTree and try again.', {
          status: 401,
          headers,
        })
      }
      if (admin && !approved(user)) {
        headers.set('Content-Type', 'text/html; charset=utf-8')
        return new Response('Access denied. <a href="/api/login">Try another Google account</a>.', {
          status: 403,
          headers,
        })
      }
      const token = random()
      await store.signIn(
        sessionHash(token),
        user,
        new Date(Date.now() + sessionLifetime * 1000),
        accountId(user),
      )
      if (!admin && !user.picture)
        headers.append('Set-Cookie', cookie('photo-checked', '1', lifetime))
      headers.append('Set-Cookie', cookie('session', token, sessionLifetime))
      return redirect(destination)
    }
    if (pathname === '/api/logout' && method === 'POST') {
      headers.append('Set-Cookie', await logout(req))
      return new Response(null, { status: 204, headers })
    }
    if (pathname === '/api/herd' && method === 'GET') {
      const user = await identity(req)
      if (!user) return json({ error: 'Sign in to access your herd.' }, 401)
      const herd = await store.read(user.ownerId)
      const data = herd?.data
      if (data != null && !isHerd(data)) throw new Error('Invalid saved herd')
      return json({
        version: herd?.version ?? 0,
        data: data ? linkBreeders(data) : null,
        email: user.email,
      })
    }
    if (pathname === '/api/herd' && method === 'PUT') {
      const { status, ...result } = await save(req, await readBody(req))
      return json(result, status)
    }
    return json({ error: 'Unknown endpoint.' }, 404)
  }

  async function api(req: Request) {
    const headers = new Headers({ 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer' })
    try {
      return await handle(req, headers)
    } catch {
      return Response.json(
        { error: 'Could not complete request. Try again later.' },
        { status: 500, headers },
      )
    }
  }
  return {
    api,
    initial,
    directory,
    switchAccount,
    save,
    saveUnits,
    saveContact,
    changeImage,
    logout,
  }
}
