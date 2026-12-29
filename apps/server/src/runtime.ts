import { r2Bucket } from './images.js'
import { createApp } from './app.js'
import { googleLogin } from './google.js'
import { turnstile } from './turnstile.js'
import { store } from '@rabbitry/db'

// SHA-256 of the one approved, lowercase Google email. Keep the address out of the public repo.
const adminEmailHash = '3e496e3049ced63ddb421152d6518c0273a2ed7f2f180e95aeab33c15cbb6544'

export function runtime(request: Request, env = process.env, admin = false) {
  const {
    APP_ORIGIN,
    ADMIN_ORIGIN,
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
  const app = admin && ADMIN_ORIGIN ? new URL(ADMIN_ORIGIN) : new URL(base.origin)
  const host = request.headers.get('host') ?? new URL(request.url).host
  // Both deployments can use the public APP_ORIGIN. Only trusted configuration
  // determines the Google callback, Turnstile hostname, and allowed write origin.
  const explicitAdmin = base.hostname.startsWith('admin.')
  const configured = ADMIN_ORIGIN
    ? ADMIN_ORIGIN === app.origin && app.host !== base.host
    : APP_ORIGIN
      ? APP_ORIGIN === base.origin
      : explicitAdmin
  if (admin && !ADMIN_ORIGIN && !explicitAdmin)
    app.hostname = 'admin.' + base.hostname.replace(/^www\./, '')
  let origin = app.origin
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
    ? configured &&
      (ADMIN_ORIGIN || app.hostname.startsWith('admin.')) &&
      app.protocol === 'https:' &&
      host === app.host
    : !explicitAdmin && !host.startsWith('admin.')
  const login =
    allowed && DATABASE_URL && GOOGLE_CLIENT_ID && GOOGLE_CLIENT_SECRET
      ? googleLogin(origin, GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET, admin)
      : null
  if (login && NODE_ENV === 'production' && !origin.startsWith('https://')) {
    throw new Error('Set APP_ORIGIN to the public HTTPS origin in production.')
  }
  return createApp({
    adminEmailHash: admin ? adminEmailHash : undefined,
    origin,
    login,
    store,
    bucket: r2Bucket(env),
    turnstile: turnstile(origin, env),
  })
}
