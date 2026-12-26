import { get, update } from 'idb-keyval'
import type { Herd } from '@rabbitry/core/model'

export type Session = {
  configured: boolean
  user: null | { name: string; email: string; picture: string | null }
}
export type Snapshot = { version: number; data: Herd }
export const seeded = import.meta.env.DEV && import.meta.env.MODE === 'seeded'
const key = seeded ? 'rabbitry:dev:herd:v1' : 'rabbitry:herd:v1'
const conflict = 'This herd changed in another tab. Reload before saving again.'

// React.use needs a stable promise across render retries. Only LocalRegister reads it.
let local: Promise<Snapshot | undefined> | undefined
export function localSnapshot() {
  return (local ??= readLocal())
}

async function readLocal() {
  const current = await get<Snapshot>(key)
  if (seeded) {
    const { seed } = await import('../dev/seed')
    return seed(current, writeLocal)
  }
  return current
}

export async function saveLocal(version: number, data: Herd): Promise<Snapshot> {
  const next = await writeLocal(version, data)
  local = Promise.resolve(next)
  return next
}

async function writeLocal(version: number, data: Herd): Promise<Snapshot> {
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
