import { createApp } from './app.js'
import { googleLogin } from './google.js'
import { store } from '@rabbitry/db'

export function runtime() {
  const {
    APP_ORIGIN,
    VERCEL_PROJECT_PRODUCTION_URL,
    DATABASE_URL,
    GOOGLE_CLIENT_ID,
    GOOGLE_CLIENT_SECRET,
    NODE_ENV,
  } = process.env
  const fallback = VERCEL_PROJECT_PRODUCTION_URL
    ? 'https://' + VERCEL_PROJECT_PRODUCTION_URL
    : 'http://localhost:5173'
  const origin = new URL(APP_ORIGIN || fallback).origin
  const login =
    DATABASE_URL && GOOGLE_CLIENT_ID && GOOGLE_CLIENT_SECRET
      ? googleLogin(origin, GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET)
      : null
  if (login && NODE_ENV === 'production' && !origin.startsWith('https://')) {
    throw new Error('Set APP_ORIGIN to the public HTTPS origin in production.')
  }
  return createApp({ origin, login, store })
}
