import { r2Bucket } from './images.js'
import { createApp } from './app.js'
import { googleLogin } from './google.js'
import { turnstile } from './turnstile.js'
import { store } from '@rabbitry/db'

export function runtime(request: Request, env = process.env) {
  const {
    APP_ORIGIN,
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
  let origin = new URL(APP_ORIGIN || fallback).origin
  // Match only a configured dev host. Never construct an OAuth callback from request headers.
  if (NODE_ENV === 'development' && DEV_TAILNET_ORIGIN) {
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
    const host = request.headers.get('host') ?? new URL(request.url).host
    if (host === tailnet.host) origin = tailnet.origin
  }
  const login =
    DATABASE_URL && GOOGLE_CLIENT_ID && GOOGLE_CLIENT_SECRET
      ? googleLogin(origin, GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET)
      : null
  if (login && NODE_ENV === 'production' && !origin.startsWith('https://')) {
    throw new Error('Set APP_ORIGIN to the public HTTPS origin in production.')
  }
  return createApp({
    origin,
    login,
    store,
    bucket: r2Bucket(env),
    turnstile: turnstile(origin, env),
  })
}
