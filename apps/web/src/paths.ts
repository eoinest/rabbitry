import { redirect } from '@tanstack/react-router'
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

// Imported IDs may be reserved path segments. Router handles URL encoding.
function recordSegment(id: string) {
  return ['new', '.', '..'].includes(id) || id.startsWith('~') ? '~' + id : id
}

const rabbitViews = {
  detail: '/$userId/rabbits/$rabbitId',
  edit: '/$userId/rabbits/$rabbitId/edit',
  pedigree: '/$userId/rabbits/$rabbitId/pedigree',
} as const

export function rabbitTarget(
  userId: string,
  id: string,
  view: keyof typeof rabbitViews = 'detail',
) {
  return { to: rabbitViews[view], params: { userId, rabbitId: recordSegment(id) } }
}

// Unscoped bookmarks need the signed-in account. Label URLs already identify the owner.
export function redirectRabbit(
  userId: string | undefined,
  segment: string,
  view: keyof typeof rabbitViews,
) {
  if (!userId) return
  throw redirect({
    ...rabbitTarget(userId, recordId(segment), view),
    search: true,
    replace: true,
    headers: { 'Cache-Control': 'private, no-store' },
  })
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
