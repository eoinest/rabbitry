import { createServerFn } from '@tanstack/react-start'
import { appendResponseHeader, getRequest, setResponseHeader } from '@tanstack/react-start/server'
import { runtime } from './runtime.server'
import { isHerd, type Herd } from '@rabbitry/core/model'

export const loadHerd = createServerFn({ method: 'GET' }).handler(() => {
  setResponseHeader('Cache-Control', 'private, no-store')
  return runtime().initial(getRequest())
})

export const saveHerd = createServerFn({ method: 'POST' })
  .validator((input: { email: string; version: number; data: Herd }) => {
    if (
      typeof input?.email !== 'string' ||
      !Number.isSafeInteger(input.version) ||
      !isHerd(input.data)
    )
      throw new Error('Invalid herd or version.')
    return input
  })
  .handler(({ data }) => runtime().save(getRequest(), data))

export const signOut = createServerFn({ method: 'POST' }).handler(async () => {
  appendResponseHeader('Set-Cookie', await runtime().logout(getRequest()))
})
