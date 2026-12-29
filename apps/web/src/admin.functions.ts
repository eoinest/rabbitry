import { createServerFn } from '@tanstack/react-start'
import { appendResponseHeader, getRequest, setResponseHeader } from '@tanstack/react-start/server'
import { runtime } from './runtime.server'

// Send account searches in the request body so names and emails stay out of URLs.
export const searchAccounts = createServerFn({ method: 'POST' })
  .validator((input: { query: string; page: number }) => {
    if (
      typeof input?.query !== 'string' ||
      input.query.length > 254 ||
      !Number.isSafeInteger(input.page) ||
      input.page < 0 ||
      input.page > 1_000_000
    )
      throw new Error('Invalid search.')
    return input
  })
  .handler(({ data }) => {
    setResponseHeader('Cache-Control', 'private, no-store')
    const request = getRequest()
    return runtime(request).directory(request, data.query.trim(), data.page)
  })

export const switchAccount = createServerFn({ method: 'POST' })
  .validator((input: { id: string; enter: boolean }) => {
    if (typeof input?.id !== 'string' || typeof input.enter !== 'boolean')
      throw new Error('Invalid account.')
    return input
  })
  .handler(async ({ data }) => {
    setResponseHeader('Cache-Control', 'private, no-store')
    const request = getRequest()
    const cookie = await runtime(request).switchAccount(request, data.id, data.enter)
    if (!cookie) return false
    appendResponseHeader('Set-Cookie', cookie)
    return true
  })
