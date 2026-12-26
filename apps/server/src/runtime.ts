import type { RequestListener } from 'node:http'
import { createApp } from './app.js'
import { googleLogin } from './google.js'
import type { store as database } from '@rabbitry/db'

export function runtime(store: typeof database, serveStatic: boolean, env = process.env) {
  const {
    APP_ORIGIN,
    VERCEL_PROJECT_PRODUCTION_URL,
    DATABASE_URL,
    GOOGLE_CLIENT_ID,
    GOOGLE_CLIENT_SECRET,
    NODE_ENV,
  } = env
  const fallback = VERCEL_PROJECT_PRODUCTION_URL
    ? 'https://' + VERCEL_PROJECT_PRODUCTION_URL
    : 'http://localhost:5173'
  const origin = new URL(APP_ORIGIN || fallback).origin
  if (NODE_ENV === 'production' && !origin.startsWith('https://')) {
    throw new Error('Set APP_ORIGIN to the public HTTPS origin in production.')
  }
  const login =
    DATABASE_URL && GOOGLE_CLIENT_ID && GOOGLE_CLIENT_SECRET
      ? googleLogin(origin, GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET)
      : null
  return createApp({ origin, login, store, production: serveStatic })
}

// Each host needs its own OAuth callback, cookie policy and write-origin check.
// Only the local dev process uses this dispatcher. Never derive a callback from a request.
export function developmentApp(store: typeof database, env = process.env): RequestListener {
  const local = runtime(store, false, env)
  if (!env.DEV_TAILNET_ORIGIN) return local
  const url = new URL(env.DEV_TAILNET_ORIGIN)
  if (
    url.protocol !== 'https:' ||
    !url.hostname.endsWith('.ts.net') ||
    url.origin !== env.DEV_TAILNET_ORIGIN
  ) {
    throw new Error('Set DEV_TAILNET_ORIGIN to the HTTPS .ts.net origin without a trailing slash.')
  }
  const tailnet = runtime(store, false, { ...env, APP_ORIGIN: url.origin })
  return (req, res) => (req.headers.host === url.host ? tailnet : local)(req, res)
}
