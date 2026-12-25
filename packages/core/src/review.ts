import type { Herd, Kind } from './model'

export type Issue = { kind: Kind; id: string; message: string }
export function review(herd: Herd) {
  const issues: Issue[] = []
  const byId = new Map(herd.rabbits.map((r) => [r.id, r]))
  const seen = new Set<string>()
  const path = new Set<string>()
  const visit = (id: string) => {
    if (path.has(id)) {
      issues.push({ kind: 'rabbits', id, message: 'Circular ancestry' })
      return
    }
    const r = byId.get(id)
    if (!r || seen.has(id)) return
    seen.add(id)
    path.add(id)
    visit(r.sireId)
    visit(r.damId)
    path.delete(id)
  }
  const pair = new Map<string, string>()
  for (const kind of ['rabbits', 'litters'] as const) {
    for (const r of herd[kind]) {
      const flag = (message: string) => issues.push({ kind, id: r.id, message })
      if ('name' in r) {
        visit(r.id)
        if (r.name && r.tattoo) {
          const key = JSON.stringify([r.name, r.tattoo]).toLowerCase()
          if (pair.has(key)) flag('Same name and tattoo as #' + pair.get(key))
          else pair.set(key, r.id)
        }
        if (!r.name && !r.tattoo) flag('No name or tattoo')
      } else if (r.weaned && r.born && r.weaned < r.born) flag('Weaned before birth')
      for (const field of ['sireId', 'damId'] as const) {
        const id = r[field]
        if (!id) continue
        const role = field === 'sireId' ? 'Sire' : 'Dam'
        const parent = byId.get(id)
        const born = 'dob' in r ? r.dob : r.born
        if (!parent) flag(role + ' #' + id + ' is missing')
        else if (parent.sex && parent.sex !== (field === 'sireId' ? 'male' : 'female'))
          flag(role + ' #' + id + ' has conflicting sex')
        else if (
          /^\d{4}-\d{2}-\d{2}$/.test(parent.dob) &&
          /^\d{4}-\d{2}-\d{2}$/.test(born) &&
          parent.dob >= born
        )
          flag(role + ' #' + id + ' is not older')
      }
    }
  }
  for (const w of herd.wool)
    if (!byId.has(w.rabbitId))
      issues.push({
        kind: 'wool',
        id: w.id,
        message: 'Unlinked rabbit ID ' + (w.rabbitId || 'unknown'),
      })
  return issues
}
