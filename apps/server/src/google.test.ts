import assert from 'node:assert/strict'
import { test } from 'node:test'
import { googleLogin, profilePicture } from './google'

const picture = 'https://lh3.googleusercontent.com/a/sample=s96-c'

test('admin login always offers an account chooser on its own callback', async () => {
  const login = googleLogin('https://admin.example.org', 'test', 'secret', true)
  const params = new URL((await login.begin('state')).url).searchParams
  assert.equal(params.get('redirect_uri'), 'https://admin.example.org/api/callback')
  assert.equal(params.get('prompt'), 'select_account')
})

test('only a photo refresh requests silent authorization for the current Google subject', async () => {
  const login = googleLogin('https://example.org', 'test', 'secret')
  const normal = new URL((await login.begin('state')).url).searchParams
  assert.equal(normal.has('prompt'), false)
  assert.equal(normal.has('login_hint'), false)
  const refresh = new URL((await login.begin('photo.state', 'subject')).url).searchParams
  assert.equal(refresh.get('prompt'), 'none')
  assert.equal(refresh.get('login_hint'), 'subject')
  assert.equal(refresh.get('scope'), normal.get('scope'))
  assert.equal(refresh.get('code_challenge_method'), 'S256')
})

test('sign-in checks UserInfo only for missing photos and requires the same subject', async (t) => {
  const user = { sub: 'sample' }
  const request = t.mock.method(globalThis, 'fetch', async () =>
    Response.json({ ...user, picture }),
  )
  assert.equal(await profilePicture({ ...user, picture }, 'token'), picture)
  assert.equal(await profilePicture(user), null)
  assert.equal(request.mock.callCount(), 0)
  assert.equal(await profilePicture(user, 'token'), picture)
  const [url, init] = request.mock.calls[0].arguments
  assert.equal(url, 'https://openidconnect.googleapis.com/v1/userinfo')
  assert.equal(new Headers(init?.headers).get('authorization'), 'Bearer token')
  assert.equal(init?.redirect, 'error')
  assert.equal(await profilePicture({ sub: 'other' }, 'token'), null)
  request.mock.mockImplementation(async () => {
    throw new Error('offline')
  })
  assert.equal(await profilePicture(user, 'token'), null)
})

test('photo retries are restricted to Google image hosts without redirects or credentials', async (t) => {
  const login = googleLogin('https://example.org', 'test', 'secret')
  const request = t.mock.method(globalThis, 'fetch', async () => new Response('photo'))
  for (const url of [
    'http://lh3.googleusercontent.com/a/sample',
    'https://lh3.googleusercontent.com.example.org/a/sample',
    'https://lh3.googleusercontent.com@example.org/a/sample',
    'https://example.org/a/sample',
  ])
    assert.equal(await login.photo(url), null)
  assert.equal(request.mock.callCount(), 0)
  assert.equal(await (await login.photo(picture))?.text(), 'photo')
  const [url, init] = request.mock.calls[0].arguments
  assert.equal(url, picture)
  assert.equal(init?.redirect, 'error')
  assert.equal(init?.headers, undefined)
})
