import type { Breeder, Herd } from '@rabbitry/core/model'

function nameKey(name: string) {
  const words =
    name
      .normalize('NFKD')
      .toLowerCase()
      .replace(/\p{M}/gu, '')
      .replaceAll('&', ' and ')
      .match(/[\p{L}\p{N}]+/gu) ?? []
  while (words.length > 1 && /^(rabbitry|rabbitries|rabbits|farms?)$/.test(words.at(-1)!))
    words.pop()
  return words.join('')
}

// Allow one insertion, deletion, substitution or adjacent transposition.
function closeSpelling(a: string, b: string) {
  if (a.length < 5 || b.length < 5 || Math.abs(a.length - b.length) > 1) return false
  let i = 0
  while (i < a.length && a[i] === b[i]) i++
  if (a.length > b.length) return a.slice(i + 1) === b.slice(i)
  if (b.length > a.length) return a.slice(i) === b.slice(i + 1)
  return (
    a.slice(i + 1) === b.slice(i + 1) ||
    (a[i] === b[i + 1] && a[i + 1] === b[i] && a.slice(i + 2) === b.slice(i + 2))
  )
}

export type Pair = [Breeder, Breeder]

export function similarBreeders(breeders: Breeder[], limit: number) {
  const exact: Pair[] = []
  const similar: Pair[] = []
  const keys = breeders.map((b) => nameKey(b.name))
  for (const [i, key] of keys.entries()) {
    if (!key) continue
    for (let j = i + 1; j < keys.length; j++) {
      // Repeated imports can produce many pairs. Keep only the visible suggestions.
      if (key === keys[j]) {
        exact.push([breeders[i], breeders[j]])
        if (exact.length === limit) return exact
      } else if (similar.length < limit && closeSpelling(key, keys[j])) {
        similar.push([breeders[i], breeders[j]])
      }
    }
  }
  return exact.concat(similar).slice(0, limit)
}

export function mergeBreeders(herd: Herd, keep: string, remove: string): Herd {
  if (
    keep === remove ||
    !herd.breeders.some((b) => b.id === keep) ||
    !herd.breeders.some((b) => b.id === remove)
  )
    throw new Error('Choose two different breeders in this herd.')
  return {
    ...herd,
    breeders: herd.breeders.filter((b) => b.id !== remove),
    rabbits: herd.rabbits.map((r) => (r.breederId === remove ? { ...r, breederId: keep } : r)),
  }
}
