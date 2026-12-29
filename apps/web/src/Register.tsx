import type { ParentLinks } from '@rabbitry/core/parentMatches'
import { createContext, use, useMemo, useState, type ReactNode } from 'react'
import { review, type Issue } from '@rabbitry/core/review'
import type { Herd, ImperialUnits, PedigreeContact } from '@rabbitry/core/model'
import { useServerFn } from '@tanstack/react-start'
import { useRouter } from '@tanstack/react-router'
import { skipToken, useQuery } from '@tanstack/react-query'
import { saveHerd } from './herd.functions'

type User = { id: string; name: string; email: string; picture: string | null }

type ImageState = {
  version: number
  images: { id: string; rabbitId: string | null }[]
}

type RegisterState = ImageState & {
  user: User
  contact: PedigreeContact
  imperial: ImperialUnits
  herd: Herd
  issues: Issue[]
  empty: boolean
  busy: boolean
  commit: (herd: Herd, parentLinks?: ParentLinks) => Promise<string | undefined>
}

const Context = createContext<RegisterState | null>(null)
export const unitsKey = (userId: string) => ['imperial', userId] as const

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
  snapshot: ImageState & { data: Herd; imperial: ImperialUnits; contact: PedigreeContact }
  children: ReactNode
}) {
  const router = useRouter()
  const persist = useServerFn(saveHerd)
  const [busy, setBusy] = useState(false)
  // Hydrate from the root loader. Only that loader and confirmed writes refresh this value.
  const { data: imperial = snapshot.imperial } = useQuery({
    queryKey: unitsKey(user.id),
    queryFn: skipToken,
    initialData: snapshot.imperial,
  })
  const herd = snapshot.data
  const empty =
    !herd.breeders.length &&
    !herd.rabbits.length &&
    !herd.litters.length &&
    !herd.wool.length &&
    !herd.originalXml
  const issues = useMemo(() => review(herd), [herd])
  async function commit(data: Herd, parentLinks?: ParentLinks) {
    setBusy(true)
    try {
      const result = await persist({
        data: { userId: user.id, email: user.email, version: snapshot.version, data, parentLinks },
      })
      if (result.status === 401) await router.invalidate({ sync: true })
      if ('error' in result) throw new Error(result.error)
      await router.invalidate({ sync: true })
      return result.createdRabbitId
    } finally {
      setBusy(false)
    }
  }
  return (
    <Context
      value={{
        user,
        version: snapshot.version,
        images: snapshot.images,
        contact: snapshot.contact,
        imperial,
        herd,
        empty,
        issues,
        busy,
        commit,
      }}
    >
      {children}
    </Context>
  )
}
