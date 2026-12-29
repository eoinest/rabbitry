import type { Animal } from './model'

// A blank parentId means the new rabbit whose ID will be assigned by the server.
export type ParentLinks = { parentId: string; childIds: string[] }

const normalize = (text: string) => text.trim().toLowerCase()
const iso = /^\d{4}-\d{2}-\d{2}$/

export function parentMatches(rabbits: Animal[], parent: Animal) {
  const role = parent.sex === 'male' ? 'sire' : parent.sex === 'female' ? 'dam' : null
  if (!role) return []
  const name = normalize(parent.name)
  const tattoo = normalize(parent.tattoo)

  // Walk upward from the draft, including any parents selected in this edit.
  const byId = new Map(rabbits.map((rabbit) => [rabbit.id, rabbit]))
  const ancestors = new Set([parent.id])
  for (const id of ancestors) {
    const rabbit = id === parent.id ? parent : byId.get(id)
    if (rabbit?.sireId) ancestors.add(rabbit.sireId)
    if (rabbit?.damId) ancestors.add(rabbit.damId)
  }

  return rabbits.flatMap((child) => {
    if (ancestors.has(child.id) || child[`${role}Id`] || !child[`${role}TextOnly`]) return []
    if (parent.id && (child.sireId === parent.id || child.damId === parent.id)) return []
    if (iso.test(parent.dob) && iso.test(child.dob) && parent.dob >= child.dob) return []
    const text = child[`${role}Name`].trim()
    const value = normalize(text)
    if (!value || (value !== name && value !== tattoo)) return []
    return [{ child, text, field: value === name ? 'name' : 'tattoo' }]
  })
}

// Resolve the selection against the same snapshot that will be written, after ID assignment.
export function linkOffspring(rabbits: Animal[], parentId: string, childIds: string[]) {
  const parent = rabbits.find((r) => r.id === parentId)
  if (!parent) return null
  const selected = new Set(childIds)
  const eligible = parentMatches(rabbits, parent).filter(({ child }) => selected.has(child.id))
  if (eligible.length !== childIds.length) return null
  return rabbits.map((child) => {
    if (!selected.has(child.id)) return child
    return parent.sex === 'male'
      ? { ...child, sireId: parent.id, sireName: '', sireTextOnly: undefined }
      : { ...child, damId: parent.id, damName: '', damTextOnly: undefined }
  })
}
