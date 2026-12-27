import { notFound } from '@tanstack/react-router'
import type { Kind } from '@rabbitry/core/model'

export type ListSearch = { q?: string; filter?: string; limit?: number }

// Remember the table that opened this rabbit without changing its shareable URL.
declare module '@tanstack/react-router' {
  interface HistoryState {
    fromBreeder?: { id: string; search: ListSearch }
  }
}

export const lists = {
  rabbits: '/rabbits',
  litters: '/litters',
  wool: '/wool',
  breeders: '/breeders',
} as const
export const createPaths = {
  rabbits: '/rabbits/new',
  litters: '/litters/new',
  wool: '/wool/new',
  breeders: '/breeders/new',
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

export function breederTarget(userId: string, id: string) {
  return { to: '/$userId/breeders/$id/edit', params: { userId, id: recordSegment(id) } } as const
}

export function recordTarget(kind: Kind, id: string, userId: string) {
  if (kind === 'breeders') return breederTarget(userId, id)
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
