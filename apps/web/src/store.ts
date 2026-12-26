import { emptyHerd, type Herd } from '@rabbitry/core/model'

export type User = { name: string; email: string; picture: string | null }
export type Snapshot = { version: number; data: Herd }
type Session = { configured: boolean; user: User | null }
const conflict = 'This herd changed in another tab. Reload before saving again.'

export class SessionExpired extends Error {}

async function request(url: 'session' | 'herd' | 'logout', body?: unknown) {
  const result = await fetch(
    '/api/' + url,
    body === undefined
      ? { cache: 'no-store' }
      : {
          method: url === 'herd' ? 'PUT' : 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(body),
        },
  )
  if (result.status === 401) throw new SessionExpired('Your session expired. Sign in again.')
  if (result.status === 409) throw new Error(conflict)
  if (result.status === 413) throw new Error('This file is too large for your account.')
  if (!result.ok) throw new Error('Could not reach Rabbitry. Check your connection and try again.')
  return result
}

export const logout = () => request('logout', {})

export async function openStore() {
  const { configured, user }: Session = await (await request('session')).json()
  if (!user) return { configured, user: null }
  const snapshot: { version: number; data: Herd | null; email: string } = await (
    await request('herd')
  ).json()
  if (snapshot.email !== user.email) throw new Error(conflict)
  return { user, snapshot: { version: snapshot.version, data: snapshot.data ?? emptyHerd() } }
}

export async function save(user: User, version: number, data: Herd): Promise<Snapshot> {
  const next = await (await request('herd', { data, version, email: user.email })).json()
  return { version: next.version, data }
}
