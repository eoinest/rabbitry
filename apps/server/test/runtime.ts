// Only loaded by the isolated Playwright dev server. A test can simulate signing into the same Google account on a second device.
import { createHash, randomUUID } from 'node:crypto'
import { testSessions } from './sessions'
import type { store } from '@rabbitry/db'
import { testBucket } from './bucket'
import { createApp } from '../src/app'

const { auth } = testSessions()
const herds = new Map<string, NonNullable<Awaited<ReturnType<typeof store.read>>>>()
const { bucket } = testBucket()
const emptyAccount = {
  version: 0,
  images: [],
  data: null,
  contact: null,
  imperial: { body: false, wool: false },
}
const adminEmail = 'operator@example.org'

export function runtime(request: Request) {
  const account = request.headers.get('x-test-account')
  const admin = new URL(request.url).hostname === 'admin.localhost'
  const origin = admin ? 'http://admin.localhost:5197' : 'http://127.0.0.1:5197'
  return createApp({
    origin,
    adminEmailHash: admin ? createHash('sha256').update(adminEmail).digest('hex') : undefined,
    turnstile: { siteKey: 'isolated-widget', verify: async (token) => token === 'isolated-token' },
    bucket,
    login: {
      cookieKey: 'isolated-key',
      async begin(state, photoOwner) {
        const result =
          photoOwner && request.headers.has('x-test-deny-photo')
            ? 'error=login_required'
            : 'code=test'
        return {
          url: origin + '/api/callback?' + result + '&state=' + state,
          codeVerifier: 'proof',
        }
      },
      async finish() {
        return {
          ownerId: account || randomUUID(),
          name: 'Sample',
          email:
            account === 'operator'
              ? adminEmail
              : request.headers.get('x-test-email') || 'sample@example.org',
          picture: request.headers.has('x-test-google-photo')
            ? 'https://lh3.googleusercontent.com/a/sample=s96-c'
            : '/rabbit.svg?avatar=sample',
        }
      },
      async photo(picture) {
        if (picture !== 'https://lh3.googleusercontent.com/a/sample=s96-c') return null
        const png = Buffer.from(
          'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=',
          'base64',
        )
        return new Response(png, { headers: { 'Content-Type': 'image/png' } })
      },
    },
    store: {
      ...auth,
      async signIn(key, user, expires, id) {
        await auth.signIn(
          key,
          request.headers.has('x-test-legacy-session') ? { ...user, picture: null } : user,
          expires,
          id,
        )
      },
      async read(owner) {
        return herds.get(owner) ?? null
      },
      async setImperial(owner, measurement, imperial) {
        const current = herds.get(owner) ?? emptyAccount
        herds.set(owner, { ...current, imperial: { ...current.imperial, [measurement]: imperial } })
      },
      async setContact(owner, contact) {
        const current = herds.get(owner) ?? emptyAccount
        if ((current.contact?.version ?? 0) !== contact.version) return false
        herds.set(owner, { ...current, contact: { ...contact, version: contact.version + 1 } })
        return true
      },
      async hasImage(owner, id) {
        return !!herds.get(owner)?.images.some((image) => image.id === id)
      },
      async save(owner, version, data, images) {
        if ((herds.get(owner)?.version ?? 0) !== version) return false
        herds.set(owner, {
          ...(herds.get(owner) ?? emptyAccount),
          version: version + 1,
          images,
          data: data ? JSON.parse(JSON.stringify(data)) : (herds.get(owner)?.data ?? null),
        })
        return true
      },
    },
  })
}
