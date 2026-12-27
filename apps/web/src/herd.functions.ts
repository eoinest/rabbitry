import { createServerFn } from '@tanstack/react-start'
import { redirect } from '@tanstack/react-router'
import { appendResponseHeader, getRequest, setResponseHeader } from '@tanstack/react-start/server'
import { runtime } from './runtime.server'
import { isHerd, type Herd } from '@rabbitry/core/model'

export const loadHerd = createServerFn({ method: 'GET' }).handler(async () => {
  setResponseHeader('Cache-Control', 'private, no-store')
  const request = getRequest()
  const result = await runtime(request).initial(request)
  if (result.photoRedirect) throw redirect(result.photoRedirect)
  return result
})

export const saveHerd = createServerFn({ method: 'POST' })
  .validator(
    (input: { userId: string; email: string; version: number; data: Herd; replace?: boolean }) => {
      if (
        typeof input?.userId !== 'string' ||
        typeof input.email !== 'string' ||
        !Number.isSafeInteger(input.version) ||
        !isHerd(input.data, { allowDraft: true })
      )
        throw new Error('Invalid herd or version.')
      return input
    },
  )
  .handler(({ data }) => {
    const request = getRequest()
    setResponseHeader('Cache-Control', 'private, no-store')
    return runtime(request).save(request, data)
  })

export const saveUnits = createServerFn({ method: 'POST' })
  .validator((input: { userId: string; imperial: boolean }) => {
    if (typeof input?.userId !== 'string' || typeof input.imperial !== 'boolean')
      throw new Error('Invalid unit preference.')
    return input
  })
  .handler(({ data }) => {
    setResponseHeader('Cache-Control', 'private, no-store')
    const request = getRequest()
    return runtime(request).saveUnits(request, data)
  })

export const signOut = createServerFn({ method: 'POST' }).handler(async () => {
  const request = getRequest()
  appendResponseHeader('Set-Cookie', await runtime(request).logout(request))
})
