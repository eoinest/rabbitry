import type { Kind } from '@rabbitry/core/model'

export const lists = { rabbits: '/rabbits', litters: '/litters', wool: '/wool' } as const
export const createPaths = {
  rabbits: '/rabbits/new',
  litters: '/litters/new',
  wool: '/wool/new',
} as const
const editPaths = {
  rabbits: '/rabbits/$id/edit',
  litters: '/litters/$id/edit',
  wool: '/wool/$id/edit',
} as const

// Imported IDs may be reserved path segments. Router handles URL encoding.
export function recordParams(id: string) {
  return { id: ['new', '.', '..'].includes(id) || id.startsWith('~') ? '~' + id : id }
}

export function rabbitTarget(userId: string, id: string) {
  return { to: '/$userId/$rabbitId' as const, params: { userId, rabbitId: recordParams(id).id } }
}

export function recordTarget(kind: Kind, id: string, userId: string) {
  return kind === 'rabbits'
    ? rabbitTarget(userId, id)
    : { to: editPaths[kind], params: recordParams(id) }
}

export function recordId(segment: string) {
  return ['~new', '~.', '~..'].includes(segment) || segment.startsWith('~~')
    ? segment.slice(1)
    : segment
}

export function loginHref(returnTo: string) {
  return returnTo === '/' ? '/api/login' : '/api/login?' + new URLSearchParams({ returnTo })
}
