import { get, update } from 'idb-keyval'
import { emptyHerd, type Herd } from '@rabbitry/core/model'

export type Session = {
  configured: boolean
  user: null | { name: string; email: string; picture: string | null }
}
export type Snapshot = { version: number; data: Herd }
const seeded = import.meta.env.DEV && import.meta.env.MODE === 'seeded'
const key = seeded ? 'rabbitry:dev:herd:v1' : 'rabbitry:herd:v1'
const conflict = 'This herd changed in another tab. Reload before saving again.'

async function request(url: string, body?: unknown) {
  const result = await fetch(
    '/api/' + url,
    body === undefined
      ? { cache: 'no-store' }
      : {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(body),
          ...(url === 'herd' ? { method: 'PUT' } : {}),
        },
  )
  if (!result.ok)
    throw new Error(
      result.status === 409
        ? conflict
        : result.status === 401
          ? 'Your session expired. Sign in again.'
          : result.status === 413
            ? 'This file is too large for cloud storage.'
            : 'Could not reach Rabbitry. Check your connection and try again.',
    )
  return result
}
export const logout = () => request('logout', {})
export async function openStore() {
  if (seeded) {
    const { seed } = await import('../dev/seed')
    return seed(await get<Snapshot>(key))
  }
  const session: Session = await (await request('session')).json()
  const snapshot: Snapshot & { email?: string } = session.user
    ? await (await request('herd')).json()
    : ((await get(key)) ?? { version: 0, data: emptyHerd() })
  if (session.user && snapshot.email !== session.user.email) throw new Error(conflict)
  return { session, snapshot: { ...snapshot, data: snapshot.data ?? emptyHerd() } }
}
export async function save(session: Session, version: number, data: Herd): Promise<Snapshot> {
  if (session.user) {
    const next = await (await request('herd', { data, version, email: session.user.email })).json()
    return { version: next.version, data }
  }
  const next = { version: version + 1, data }
  let stale = false
  await update<Snapshot>(key, (prev) => {
    if (prev && prev.version !== version) {
      stale = true
      return prev
    }
    return next
  })
  if (stale) throw new Error(conflict)
  return next
}
