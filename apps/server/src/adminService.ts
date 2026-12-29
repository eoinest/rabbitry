import { timingSafeEqual } from 'node:crypto'
import type { createApp } from './app.js'

type App = ReturnType<typeof createApp>
export const servicePath = '/api/admin-service'
const privateHeaders = { 'Cache-Control': 'private, no-store', 'Referrer-Policy': 'no-referrer' }

// Only pass application cookies and request metadata. Never forward client-supplied
// authorization, routing headers, or an arbitrary destination between deployments.
function requestHeaders(req: Request) {
  const headers = new Headers()
  const cookies = req.headers
    .get('cookie')
    ?.split(/;\s*/)
    .filter((value) => value.startsWith('__Host-rabbitry-admin-'))
  if (cookies?.length) headers.set('Cookie', cookies.join('; '))
  const origin = req.headers.get('origin')
  if (origin) headers.set('Origin', origin)
  return headers
}

function apiResponse(response: Response) {
  const headers = new Headers(privateHeaders)
  for (const name of [
    'content-type',
    'location',
    'x-content-type-options',
    'cross-origin-resource-policy',
  ]) {
    const value = response.headers.get(name)
    if (value) headers.set(name, value)
  }
  for (const value of response.headers.getSetCookie()) {
    if (value.startsWith('__Host-rabbitry-admin-')) headers.append('Set-Cookie', value)
  }
  return new Response(response.body, { status: response.status, headers })
}

// This client only runs on the separate admin server. The backend owns Google
// verification, the database, and the bucket, and rechecks the session on each call.
export function adminClient(backend: string, key: string): App {
  async function send(req: Request, action: keyof App, body?: BodyInit, contentType?: string) {
    const headers = requestHeaders(req)
    headers.set('Authorization', 'Bearer ' + key)
    headers.set('X-Admin-Action', action)
    if (contentType) headers.set('Content-Type', contentType)
    if (action === 'api') {
      const url = new URL(req.url)
      headers.set('X-Admin-Path', url.pathname + url.search)
      headers.set('X-Admin-Method', req.method)
    }
    return fetch(backend + servicePath, {
      method: 'POST',
      headers,
      body,
      redirect: 'manual',
      cache: 'no-store',
    })
  }

  async function call(req: Request, action: Exclude<keyof App, 'api'>, input?: unknown) {
    const response =
      input instanceof FormData
        ? await send(req, action, input)
        : await send(req, action, JSON.stringify(input ?? null), 'application/json')
    if (!response.ok) throw new Error('Admin service unavailable.')
    return response.json()
  }

  return {
    initial: (req) => call(req, 'initial'),
    directory: (req, query, page) => call(req, 'directory', { query, page }),
    switchAccount: (req, id, enter) => call(req, 'switchAccount', { id, enter }),
    save: (req, data) => call(req, 'save', data),
    saveContact: (req, data) => call(req, 'saveContact', data),
    saveUnits: (req, data) => call(req, 'saveUnits', data),
    logout: (req) => call(req, 'logout'),
    changeImage(req, { change, ...data }) {
      const form = new FormData()
      form.set('data', JSON.stringify(data))
      form.set('change', change)
      return call(req, 'changeImage', form)
    },
    async api(req) {
      const body = req.body ? await req.arrayBuffer() : undefined
      return apiResponse(await send(req, 'api', body, req.headers.get('content-type') ?? undefined))
    },
  }
}

// The service credential authenticates the deployment only. Every operation
// below still requires its own Google session and the usual account checks.
export async function adminService(req: Request, origin: string, key: string, app: App) {
  const deny = () => new Response(null, { status: 404, headers: privateHeaders })
  const expected = Buffer.from('Bearer ' + key)
  const auth = Buffer.from(req.headers.get('authorization') ?? '')
  if (
    req.method !== 'POST' ||
    key.length < 32 ||
    expected.length !== auth.length ||
    !timingSafeEqual(expected, auth)
  )
    return deny()

  const headers = requestHeaders(req)
  const action = req.headers.get('x-admin-action')
  if (action === 'api') {
    const path = req.headers.get('x-admin-path')
    const method = req.headers.get('x-admin-method')
    if (!path?.startsWith('/api/') || !method || !['GET', 'HEAD', 'POST', 'PUT'].includes(method))
      return deny()
    const type = req.headers.get('content-type')
    if (type) headers.set('Content-Type', type)
    const body = method === 'POST' || method === 'PUT' ? await req.arrayBuffer() : undefined
    return app.api(new Request(origin + path, { method, headers, body }))
  }

  const request = new Request(origin, { method: 'POST', headers })
  const json = (result: unknown) => Response.json(result, { headers: privateHeaders })
  if (action === 'initial') return json(await app.initial(request))
  if (headers.get('origin') !== origin) return deny()
  switch (action) {
    case 'directory': {
      const { query, page } = await req.json()
      return json(await app.directory(request, query, page))
    }
    case 'switchAccount': {
      const { id, enter } = await req.json()
      return json(await app.switchAccount(request, id, enter))
    }
    case 'save':
      return json(await app.save(request, await req.json()))
    case 'saveContact':
      return json(await app.saveContact(request, await req.json()))
    case 'saveUnits':
      return json(await app.saveUnits(request, await req.json()))
    case 'logout':
      return json(await app.logout(request))
    case 'changeImage': {
      const form = await req.formData()
      const data = form.get('data')
      const change = form.get('change')
      if (typeof data !== 'string' || !change) return deny()
      return json(await app.changeImage(request, { ...JSON.parse(data), change }))
    }
    default:
      return deny()
  }
}
