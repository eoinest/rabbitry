import type { Identity, store } from '@rabbitry/db'

// Shared by the isolated OAuth provider and the server tests.
export function testSessions() {
  const sessions = new Map<string, Identity>()
  const accounts = new Map<string, Identity>()
  const visits = new Map<string, { target: Identity; expiresAt: Date; actorId: string }>()
  const auth: Pick<
    typeof store,
    'signIn' | 'setPicture' | 'session' | 'signOut' | 'directory' | 'switchAccount' | 'access'
  > = {
    async signIn(key, user, _expires, id) {
      sessions.set(key, user)
      accounts.set(id, user)
    },
    async setPicture(key, ownerId, picture) {
      const user = sessions.get(key)
      if (user?.ownerId === ownerId && !user.picture) sessions.set(key, { ...user, picture })
    },
    async session(key) {
      return sessions.get(key) ?? null
    },
    async signOut(key) {
      sessions.delete(key)
      visits.delete(key)
    },
    async directory(query, offset, limit) {
      const rows = Array.from(accounts, ([id, { name, email }]) => ({
        id,
        name,
        email,
        farm: '',
        updatedAt: null,
      })).filter(({ id, name, email }) =>
        [id, name, email].some((value) => value.toLowerCase().includes(query.toLowerCase())),
      )
      return { total: rows.length, accounts: rows.slice(offset, offset + limit) }
    },
    async access(key, actorId) {
      const visit = visits.get(key)
      return visit && visit.actorId === actorId && visit.expiresAt > new Date() ? visit : null
    },
    async switchAccount(key, next, actorId, id) {
      const actor = sessions.get(key)
      if (actor?.ownerId !== actorId) return false
      if (id) {
        const target = accounts.get(id)
        if (!target) return false
        visits.set(next, { target, actorId, expiresAt: new Date(Date.now() + 900_000) })
      }
      visits.delete(key)
      sessions.delete(key)
      sessions.set(next, actor)
      return true
    },
  }
  return { auth, sessions, accounts, visits }
}
