import { createHash, randomBytes } from 'node:crypto'
import { fileURLToPath } from 'node:url'
import { parse, serialize } from 'cookie'
import express, { type ErrorRequestHandler, type Request } from 'express'
import type { store as database, Identity } from '@rabbitry/db'
import type { googleLogin } from './google.js'

interface Config {
  origin: string
  login: ReturnType<typeof googleLogin> | null
  store: typeof database
  production?: boolean
}

const random = () => randomBytes(32).toString('base64url')
const digest = (token: string) => createHash('sha256').update(token).digest('hex')
const lifetime = 60 * 60 * 24 * 14

export function createApp({ origin, login, store, production }: Config) {
  const app = express()
  app.disable('x-powered-by')
  const secure = origin.startsWith('https://')
  const prefix = secure ? '__Host-rabbitry-' : 'rabbitry-'
  const cookie = (key: string, value: string, maxAge: number) =>
    serialize(prefix + key, value, { httpOnly: true, sameSite: 'lax', path: '/', secure, maxAge })
  const get = (req: Request, key: string) => parse(req.headers.cookie || '')[prefix + key]
  async function identity(req: Request) {
    const token = get(req, 'session')
    return login && token ? store.session(digest(token)) : null
  }

  app.use('/api', (req, res, next) => {
    res.set('Cache-Control', 'no-store')
    res.set('Referrer-Policy', 'no-referrer')
    if (!['GET', 'HEAD'].includes(req.method) && req.get('origin') !== origin) {
      res.status(403).json({ error: 'Unexpected origin.' })
      return
    }
    next()
  })
  app.get('/api/session', async (req, res) => {
    const user = await identity(req)
    res.json({
      configured: !!login,
      user: user && { name: user.name, email: user.email, picture: user.picture },
    })
  })
  app.get('/api/login', async (_, res) => {
    if (!login) return res.status(503).send('Google sign-in is unavailable.')
    const state = random()
    const { url, codeVerifier } = await login.begin(state)
    res.setHeader('Set-Cookie', cookie('oauth', state + ':' + codeVerifier, 600))
    res.redirect(url)
  })
  app.get('/api/callback', async (req, res) => {
    const [state, verifier] = (get(req, 'oauth') || '').split(':')
    res.append('Set-Cookie', cookie('oauth', '', 0))
    const { code } = req.query
    if (!login || !state || !verifier || req.query.state !== state || typeof code !== 'string') {
      return res.status(400).send('Sign-in stopped. Return to Rabbitry and try again.')
    }
    let user: Identity
    try {
      user = await login.finish(code, verifier)
    } catch {
      return res.status(401).send('Google sign-in failed. Return to Rabbitry and try again.')
    }
    const token = random()
    await store.signIn(digest(token), user, new Date(Date.now() + lifetime * 1000))
    res.append('Set-Cookie', cookie('session', token, lifetime))
    res.redirect('/')
  })
  app.post('/api/logout', async (req, res) => {
    const token = get(req, 'session')
    if (token && login) await store.signOut(digest(token))
    res.append('Set-Cookie', cookie('session', '', 0))
    res.status(204).end()
  })
  app.use('/api/herd', async (req, res, next) => {
    const user = await identity(req)
    if (!user) return res.status(401).json({ error: 'Sign in to access your herd.' })
    res.locals.user = user
    next()
  })
  app.get('/api/herd', async (_, res) => {
    const user: Identity = res.locals.user
    const herd = await store.read(user.ownerId)
    res.json({ version: herd?.version ?? 0, data: herd?.data ?? null, email: user.email })
  })
  app.put('/api/herd', express.json({ limit: '10mb' }), async (req, res) => {
    const user: Identity = res.locals.user
    const { email, version, data } = req.body ?? {}
    if (
      !Number.isSafeInteger(version) ||
      version < 0 ||
      version >= 2147483647 ||
      !Array.isArray(data?.rabbits) ||
      !Array.isArray(data?.litters) ||
      !Array.isArray(data?.wool)
    ) {
      return res.status(400).json({ error: 'Invalid herd or version.' })
    }
    if (email !== user.email || !(await store.save(user.ownerId, version, data))) {
      return res.status(409).json({ error: 'Account or herd changed. Reload before saving.' })
    }
    res.json({ version: version + 1 })
  })
  app.use('/api', (_, res) => res.status(404).json({ error: 'Unknown endpoint.' }))
  if (production) {
    const web = fileURLToPath(new URL('../../web/dist/', import.meta.url))
    app.use(express.static(web))
    app.get('/{*path}', (_, res) => res.sendFile('index.html', { root: web }))
  }
  const errors: ErrorRequestHandler = (error, _req, res, _next) => {
    if (error.status === 413) return res.status(413).json({ error: 'Herd exceeds 10 MB.' })
    if (error.status === 400) return res.status(400).json({ error: 'Invalid request.' })
    res.status(500).json({ error: 'Could not complete request. Try again later.' })
  }
  app.use(errors)
  return app
}
