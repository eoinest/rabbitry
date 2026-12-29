import type { ParentLinks } from '@rabbitry/core/parentMatches'
import { createServerFn } from '@tanstack/react-start'
import { redirect } from '@tanstack/react-router'
import { appendResponseHeader, getRequest, setResponseHeader } from '@tanstack/react-start/server'
import { runtime } from './runtime.server'
import { isHerd, type Herd, type ImperialUnits, type PedigreeContact } from '@rabbitry/core/model'

export const loadHerd = createServerFn({ method: 'GET' }).handler(async () => {
  setResponseHeader('Cache-Control', 'private, no-store')
  const request = getRequest()
  const result = await runtime(request).initial(request)
  if (result.photoRedirect) throw redirect(result.photoRedirect)
  return result
})

export const saveHerd = createServerFn({ method: 'POST' })
  .validator(
    (input: {
      userId: string
      email: string
      version: number
      data: Herd
      parentLinks?: ParentLinks
    }) => {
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
  .validator((input: { userId: string; measurement: keyof ImperialUnits; imperial: boolean }) => {
    if (
      typeof input?.userId !== 'string' ||
      (input.measurement !== 'body' && input.measurement !== 'wool') ||
      typeof input.imperial !== 'boolean'
    )
      throw new Error('Invalid unit preference.')
    return input
  })
  .handler(({ data }) => {
    setResponseHeader('Cache-Control', 'private, no-store')
    const request = getRequest()
    return runtime(request).saveUnits(request, data)
  })

export const saveContact = createServerFn({ method: 'POST' })
  .validator((input: PedigreeContact & { userId: string }) => {
    if (
      typeof input?.userId !== 'string' ||
      typeof input.farmName !== 'string' ||
      input.farmName.length > 120 ||
      typeof input.farmAddress !== 'string' ||
      input.farmAddress.length > 240 ||
      !Array.isArray(input.additionalAddresses) ||
      input.additionalAddresses.some(
        (address) => typeof address !== 'string' || address.length > 240,
      ) ||
      typeof input.name !== 'string' ||
      input.name.length > 120 ||
      typeof input.address !== 'string' ||
      input.address.length > 240 ||
      typeof input.phone !== 'string' ||
      input.phone.length > 40 ||
      !Number.isSafeInteger(input.version) ||
      input.version < 0 ||
      input.version >= 2147483647
    )
      throw new Error('Invalid pedigree contact details.')
    return input
  })
  .handler(({ data }) => {
    setResponseHeader('Cache-Control', 'private, no-store')
    const request = getRequest()
    return runtime(request).saveContact(request, data)
  })

export const signOut = createServerFn({ method: 'POST' }).handler(async () => {
  const request = getRequest()
  appendResponseHeader('Set-Cookie', await runtime(request).logout(request))
})

export const changeImage = createServerFn({ method: 'POST' })
  .validator((form: FormData) => {
    if (!(form instanceof FormData)) throw new Error('Invalid image request.')
    const userId = form.get('userId')
    const version = form.get('version')
    const rabbitId = form.get('rabbitId')
    const change = form.get('change')
    if (
      typeof userId !== 'string' ||
      typeof version !== 'string' ||
      !/^\d+$/.test(version) ||
      Number(version) >= 2147483647 ||
      (rabbitId !== null && (typeof rabbitId !== 'string' || !rabbitId)) ||
      !change ||
      form.getAll('change').length !== 1
    )
      throw new Error('Invalid image request.')
    return { userId, version: Number(version), rabbitId, change }
  })
  .handler(({ data }) => {
    setResponseHeader('Cache-Control', 'private, no-store')
    const request = getRequest()
    return runtime(request).changeImage(request, data)
  })
