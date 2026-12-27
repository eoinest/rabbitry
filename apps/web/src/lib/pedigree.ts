import { ANCESTOR_SLOTS, buildPedigree, emptyAncestor, formatDate } from '@pedigree/iagarb'
import { rabbitsWithBreeders, type Herd, type PedigreeContact } from '@rabbitry/core/model'

export function preparePedigree(
  herd: Herd,
  id: string,
  farm?: Pick<PedigreeContact, 'farmName' | 'farmAddress'>,
) {
  const normalize = (name: string) => name.trim().toLowerCase()
  const unique = new Map<string, string | null>()
  for (const rabbit of herd.rabbits) {
    const key = normalize(rabbit.name)
    if (key) unique.set(key, unique.has(key) ? null : rabbit.id)
  }

  // Resolve names only for name-only imports with a single possible match.
  // Blank the lookup hints so the renderer cannot silently guess another ID.
  const rabbits = rabbitsWithBreeders(herd).map((r) => ({
    ...r,
    sireId: r.sireId || (!r.sireTextOnly && unique.get(normalize(r.sireName))) || '',
    damId: r.damId || (!r.damTextOnly && unique.get(normalize(r.damName))) || '',
    sireName: '',
    damName: '',
  }))
  const byId = new Map(rabbits.map((r) => [r.id, r]))
  const subject = byId.get(id)
  if (!subject) return null

  // Compare IDs within each branch so shared ancestors across branches are retained.
  const source = new Map(herd.rabbits.map((r) => [r.id, r]))
  const pedigree = buildPedigree(rabbits, id)
  // Never pair the account's farm address with a different breeder.
  if (farm && !subject.breeder.trim() && !subject.address.trim()) {
    pedigree.rabbit.breeder = farm.farmName
    pedigree.rabbit.address = farm.farmAddress
  }
  if (subject.judging) {
    const { evaluationDate, shearingDate } = subject.judging
    pedigree.judging = {
      ...pedigree.judging,
      ...subject.judging,
      evaluationDate: formatDate(evaluationDate ?? ''),
      shearingDate: formatDate(shearingDate ?? ''),
    }
  }
  let cycle = false
  ANCESTOR_SLOTS.forEach(({ key }, index) => {
    let current = subject
    const path = new Set([id])
    for (const [level, side] of [...key].entries()) {
      const parent = byId.get(side === 'S' ? current.sireId : current.damId)
      // A parent reference can carry the only name for a linked, unnamed ancestor.
      // Use it for display only, and keep walking the link for earlier generations.
      if (level + 1 === key.length && !parent?.name.trim()) {
        const original = source.get(current.id)!
        pedigree.ancestors[index]!.name = side === 'S' ? original.sireName : original.damName
      }
      if (!parent) break
      if (path.has(parent.id)) {
        cycle = true
        pedigree.ancestors[index] = emptyAncestor()
        break
      }
      path.add(parent.id)
      current = parent
    }
  })
  return { pedigree, cycle }
}
