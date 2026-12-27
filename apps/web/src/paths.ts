import { notFound } from '@tanstack/react-router'
import type { Kind } from '@rabbitry/core/model'

export const lists = { rabbits: '/rabbits', litters: '/litters', wool: '/wool' } as const
export const createPaths = {
  rabbits: '/rabbits/new',
  litters: '/litters/new',
  wool: '/wool/new',
} as const
const editPaths = {
  litters: '/litters/$id/edit',
  wool: '/wool/$id/edit',
} as const

// Imported litter and wool IDs may be reserved path segments. Router handles URL encoding.
function recordSegment(id: string) {
  return ['new', '.', '..'].includes(id) || id.startsWith('~') ? '~' + id : id
}

const rabbitViews = {
  detail: '/$userId/$rabbitId',
  edit: '/$userId/rabbits/$rabbitId/edit',
} as const

export function rabbitTarget(
  userId: string,
  rabbitId: string,
  view: keyof typeof rabbitViews = 'detail',
) {
  return { to: rabbitViews[view], params: { userId, rabbitId } }
}

const rabbitUuid = /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/

export function validateRabbitPath({ userId, rabbitId }: { userId: string; rabbitId: string }) {
  if (!/^[a-f0-9]{32}$/.test(userId) || !rabbitUuid.test(rabbitId)) throw notFound()
}

export function recordTarget(kind: Kind, id: string, userId: string) {
  return kind === 'rabbits'
    ? rabbitTarget(userId, id)
    : { to: editPaths[kind], params: { id: recordSegment(id) } }
}

export function loginHref(returnTo: string) {
  return returnTo === '/' ? '/api/login' : '/api/login?' + new URLSearchParams({ returnTo })
}

export function recordId(segment: string) {
  return ['~new', '~.', '~..'].includes(segment) || segment.startsWith('~~')
    ? segment.slice(1)
    : segment
}
