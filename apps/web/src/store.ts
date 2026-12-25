import { get, update } from 'idb-keyval'
import { emptyHerd, newAnimal, type Herd } from '@rabbitry/core/model'

export type Session = { configured: boolean; user: null | { name: string; email: string } }
export type Snapshot = { version: number; data: Herd }
const key = 'rabbitry:herd:v1'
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
export function sample(): Herd {
  const rabbits = [
    ['Basil', 'FL01', 'male', '2022-03-24', 'Black', '', ''],
    ['Clover', 'FL02', 'female', '2022-06-12', 'White', '', ''],
    ['Maple', 'FL03', 'female', '2023-04-05', 'Chestnut', '1', '2'],
    ['Ash', 'FL04', 'male', '2023-01-17', 'Blue', '', ''],
    ['Poppy', 'FL05', 'female', '2025-03-18', 'White', '4', '3'],
    ['Juniper', 'FL06', 'male', '2025-03-18', 'Blue', '4', '3'],
  ].map(([name, tattoo, sex, dob, color, sireId, damId], i) => ({
    ...newAnimal(String(i + 1)),
    name,
    tattoo,
    sex: sex as 'male' | 'female',
    dob,
    color,
    sireId,
    damId,
    breed: 'German Angora',
    breeder: 'Fern Lane',
  }))
  return {
    rabbits,
    litters: [
      {
        id: '1',
        sireId: '4',
        damId: '3',
        bred: '2025-02-15',
        born: '2025-03-18',
        weaned: '2025-05-13',
        numberBorn: '2',
        numberWeaned: '2',
        notes: '',
      },
    ],
    wool: [
      {
        id: '1',
        rabbitId: '3',
        date: '2025-06-01',
        prime: '245',
        grade2: '32',
        combings: '14',
        bodyWeight: '4150',
        notes: '',
      },
    ],
  }
}
