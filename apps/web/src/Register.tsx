import { createContext, use, useMemo, useState, type ReactNode } from 'react'
import { review, type Issue } from '@rabbitry/core/review'
import type { Herd } from '@rabbitry/core/model'
import { useServerFn } from '@tanstack/react-start'
import { useRouter } from '@tanstack/react-router'
import { saveHerd } from './herd.functions'
import { saveLocal, type Session, type Snapshot } from './store'

type RegisterState = {
  session: Session
  herd: Herd
  issues: Issue[]
  empty: boolean
  busy: boolean
  commit: (herd: Herd) => Promise<void>
}

const Context = createContext<RegisterState | null>(null)

export function useRegister() {
  const value = use(Context)
  if (!value) throw new Error('Missing register')
  return value
}

export function Register({
  session,
  snapshot,
  children,
}: {
  session: Session
  snapshot: Snapshot
  children: ReactNode
}) {
  const [local, setLocal] = useState(snapshot)
  const saved = session.user ? snapshot : local
  const router = useRouter()
  const persist = useServerFn(saveHerd)
  const [busy, setBusy] = useState(false)
  const herd = saved.data
  const empty =
    !herd.rabbits.length && !herd.litters.length && !herd.wool.length && !herd.originalXml
  const issues = useMemo(() => review(herd), [herd])
  async function commit(data: Herd) {
    setBusy(true)
    try {
      if (!session.user) {
        setLocal(await saveLocal(saved.version, data))
        return
      }
      const result = await persist({
        data: { email: session.user.email, version: saved.version, data },
      })
      if (result.error) throw new Error(result.error)
      await router.invalidate({ sync: true })
    } finally {
      setBusy(false)
    }
  }
  return <Context value={{ session, herd, empty, issues, busy, commit }}>{children}</Context>
}
