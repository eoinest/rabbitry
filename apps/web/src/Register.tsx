import { createContext, use, useMemo, useState, type ReactNode } from 'react'
import { review, type Issue } from '@rabbitry/core/review'
import type { Herd } from '@rabbitry/core/model'
import { useServerFn } from '@tanstack/react-start'
import { useRouter } from '@tanstack/react-router'
import { saveHerd } from './herd.functions'

type User = { id: string; name: string; email: string; picture: string | null }

type RegisterState = {
  user: User
  herd: Herd
  issues: Issue[]
  empty: boolean
  busy: boolean
  commit: (herd: Herd, options?: { replace: boolean }) => Promise<string | undefined>
}

const Context = createContext<RegisterState | null>(null)

export function useRegister() {
  const value = use(Context)
  if (!value) throw new Error('Missing register')
  return value
}

export function Register({
  user,
  snapshot,
  children,
}: {
  user: User
  snapshot: { version: number; data: Herd }
  children: ReactNode
}) {
  const router = useRouter()
  const persist = useServerFn(saveHerd)
  const [busy, setBusy] = useState(false)
  const herd = snapshot.data
  const empty =
    !herd.rabbits.length && !herd.litters.length && !herd.wool.length && !herd.originalXml
  const issues = useMemo(() => review(herd), [herd])
  async function commit(data: Herd, { replace } = { replace: false }) {
    setBusy(true)
    try {
      const result = await persist({
        data: { email: user.email, version: snapshot.version, data, replace },
      })
      if (result.status === 401) await router.invalidate({ sync: true })
      if (result.error) throw new Error(result.error)
      await router.invalidate({ sync: true })
      return result.createdRabbitId
    } finally {
      setBusy(false)
    }
  }
  return <Context value={{ user, herd, empty, issues, busy, commit }}>{children}</Context>
}
