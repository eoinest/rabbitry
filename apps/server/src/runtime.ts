import { r2Bucket } from './images.js'
import { createApp } from './app.js'
import { adminClient, adminService, servicePath } from './adminService.js'
import { googleLogin } from './google.js'
import { turnstile } from './turnstile.js'
import { store } from '@rabbitry/db'

// SHA-256 of the one approved, lowercase Google email. Keep the address out of the public repo.
const adminEmailHash = '3e496e3049ced63ddb421152d6518c0273a2ed7f2f180e95aeab33c15cbb6544'

export function runtime(request: Request, env = process.env, admin = false) {
  const {
    APP_ORIGIN,
    ADMIN_ORIGIN,
    ADMIN_SERVICE_KEY,
    DEV_TAILNET_ORIGIN,
    VERCEL_PROJECT_PRODUCTION_URL,
    DATABASE_URL,
    GOOGLE_CLIENT_ID,
    GOOGLE_CLIENT_SECRET,
    NODE_ENV,
  } = env
  const fallback = VERCEL_PROJECT_PRODUCTION_URL
    ? 'https://' + VERCEL_PROJECT_PRODUCTION_URL
    : 'http://localhost:5173'
  const base = new URL(APP_ORIGIN || fallback)
  const dashboard = new URL(ADMIN_ORIGIN || base.origin)
  const host = request.headers.get('host') ?? new URL(request.url).host
  // Derive both trusted origins from deployment configuration, never request headers.
  if (!ADMIN_ORIGIN && !base.hostname.startsWith('admin.'))
    dashboard.hostname = 'admin.' + base.hostname.replace(/^www\./, '')
  const configured =
    dashboard.protocol === 'https:' &&
    (ADMIN_ORIGIN
      ? ADMIN_ORIGIN === dashboard.origin && dashboard.host !== base.host
      : dashboard.hostname.startsWith('admin.') &&
        (APP_ORIGIN ? APP_ORIGIN === base.origin : base.hostname.startsWith('admin.')))
  const shared =
    configured &&
    base.protocol === 'https:' &&
    dashboard.host !== base.host &&
    ADMIN_SERVICE_KEY &&
    ADMIN_SERVICE_KEY.length >= 32
  let origin = admin ? dashboard.origin : base.origin
  // Match only a configured dev host. Never construct an OAuth callback from request headers.
  if (!admin && NODE_ENV === 'development' && DEV_TAILNET_ORIGIN) {
    const tailnet = new URL(DEV_TAILNET_ORIGIN)
    if (
      tailnet.protocol !== 'https:' ||
      !tailnet.hostname.endsWith('.ts.net') ||
      tailnet.origin !== DEV_TAILNET_ORIGIN
    ) {
      throw new Error(
        'Set DEV_TAILNET_ORIGIN to the HTTPS .ts.net origin without a trailing slash.',
      )
    }
    if (host === tailnet.host) origin = tailnet.origin
  }
  // A preview alias, the public build, or missing configuration cannot enable admin access.
  const allowed = admin
    ? configured && host === dashboard.host
    : !base.hostname.startsWith('admin.') && !host.startsWith('admin.') && host !== dashboard.host
  if (admin && allowed && shared && ADMIN_SERVICE_KEY)
    return adminClient(base.origin, ADMIN_SERVICE_KEY)
  const google = (site: string, isAdmin: boolean) =>
    allowed && DATABASE_URL && GOOGLE_CLIENT_ID && GOOGLE_CLIENT_SECRET
      ? googleLogin(site, GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET, isAdmin)
      : null
  const login = google(origin, admin)
  if (login && NODE_ENV === 'production' && !origin.startsWith('https://')) {
    throw new Error('Set APP_ORIGIN to the public HTTPS origin in production.')
  }
  const bucket = r2Bucket(env)
  const app = createApp({
    adminEmailHash: admin ? adminEmailHash : undefined,
    adminCallbackOrigin: !admin && shared && host === base.host ? dashboard.origin : undefined,
    origin,
    login,
    store,
    bucket,
    turnstile: admin ? null : turnstile(origin, env),
  })
  if (
    !admin &&
    shared &&
    ADMIN_SERVICE_KEY &&
    host === base.host &&
    new URL(request.url).pathname === servicePath
  ) {
    const backend = createApp({
      origin: dashboard.origin,
      adminEmailHash,
      store,
      bucket,
      login: google(base.origin, true),
      turnstile: null,
    })
    return {
      ...app,
      api: (req: Request) => adminService(req, dashboard.origin, ADMIN_SERVICE_KEY, backend),
    }
  }
  return app
}
