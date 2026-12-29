import { emptyPoints, type Pedigree, type Rabbit } from '@pedigree/iagarb'

export const judgingFields = {
  evaluationDate: 'Evaluation date',
  ageAtJudging: 'Age at judging',
  shearingDate: 'Certified shearing date',
  judge: 'Judge',
  location: 'Location',
  comments: 'Comments',
} as const satisfies Record<keyof Pedigree['judging'], string>
export const judgingKeys = Object.keys(judgingFields) as (keyof typeof judgingFields)[]

export interface ImperialUnits {
  body: boolean
  wool: boolean
}

export interface PedigreeContact {
  farmName: string
  farmAddress: string
  additionalAddresses: string[]
  name: string
  address: string
  phone: string
  version: number
}

export interface Breeder {
  id: string
  name: string
  address: string
}

export interface Animal extends Rabbit {
  // Linked breeders supply the flat name and address used by pedigree and exchange files.
  breederId?: string
  // Source CID for matching the original Rabbit Register XML on export.
  xmlId?: string
  // Imported names may be lookup hints. A name typed in the editor is literal.
  sireTextOnly?: boolean
  damTextOnly?: boolean
  judging?: Partial<Pedigree['judging']>
  area: string
  notes: string
  weight: string
  registration: string
  died: string
  sold: string
}
export interface Litter {
  id: string
  sireId: string
  damId: string
  bred: string
  born: string
  weaned: string
  numberBorn: string
  numberWeaned: string
  numberButchered?: string
  numberKept?: string
  notes: string
}
export interface Wool {
  id: string
  rabbitId: string
  date: string
  prime: string
  grade2: string
  combings: string
  bodyWeight: string
  notes: string
}
export const maxRabbitPhotos = 16
export const maxUploadBytes = 4 * 1024 * 1024

export interface Herd {
  breeders: Breeder[]
  rabbits: Animal[]
  litters: Litter[]
  wool: Wool[]
  originalXml?: string
}
export const emptyHerd = (): Herd => ({ rabbits: [], litters: [], wool: [], breeders: [] })
export const newAnimal = (id: string): Animal => ({
  id,
  name: '',
  callName: '',
  color: '',
  breed: '',
  sex: '',
  dob: '',
  tattoo: '',
  breeder: '',
  owner: '',
  address: '',
  sireId: '',
  damId: '',
  sireName: '',
  damName: '',
  gwAw: '',
  points: emptyPoints(),
  area: 'Active_I:Active',
  notes: '',
  weight: '',
  registration: '',
  died: '',
  sold: '',
})
export type Kind = 'rabbits' | 'litters' | 'wool' | 'breeders'
export const archived = (r: Animal) => /^arch/i.test(r.area)
export const label = (r: Animal) => r.name || r.tattoo || 'Unnamed rabbit'
export const labelWithTattoo = (r: Animal) =>
  r.name && r.tattoo ? `${r.name} · ${r.tattoo}` : label(r)

// Only exact matches link records. Empty and unresolved source references stay unlinked.
export function remapRabbitIds(herd: Herd, ids: Map<string, string>): Herd {
  const reference = (id: string) => id && (ids.get(id) ?? id)
  const parents = <T extends Animal | Litter>(row: T) => ({
    ...row,
    sireId: reference(row.sireId),
    damId: reference(row.damId),
  })
  return {
    ...herd,
    rabbits: herd.rabbits.map((r) => ({ ...parents(r), id: ids.get(r.id) ?? r.id })),
    litters: herd.litters.map(parents),
    wool: herd.wool.map((w) => ({ ...w, rabbitId: reference(w.rabbitId) })),
  }
}

// Older snapshots and exchange files store breeder details on each rabbit.
export type HerdData = Omit<Herd, 'breeders'> & { breeders?: Breeder[] }

export const breederKey = (name: string, address: string) => JSON.stringify([name, address])

// Store each name and address once. The flat Rabbit fields are for exchange files.
export function linkBreeders(data: HerdData): Herd {
  const breeders = (data.breeders ?? []).map(({ id, name, address }) => ({ id, name, address }))
  const ids = new Set(breeders.map((b) => b.id))
  const byDetails = new Map(breeders.map((b) => [breederKey(b.name, b.address), b.id]))
  // Stable across reads of a legacy herd, even before its first save.
  let next = 1
  const rabbits = data.rabbits.map((rabbit) => {
    let breederId = rabbit.breederId
    if (!breederId) {
      const { breeder: name, address } = rabbit
      // An address alone is not enough to identify a breeder. Keep it on the rabbit.
      if (!name.trim()) return rabbit
      const details = breederKey(name, address)
      breederId = byDetails.get(details)
      if (!breederId) {
        while (ids.has(String(next))) next++
        breederId = String(next++)
        breeders.push({ id: breederId, name, address })
        byDetails.set(details, breederId)
      }
    }
    return { ...rabbit, breederId, breeder: '', address: '' }
  })
  return { ...data, breeders, rabbits }
}

export function rabbitsWithBreeders(herd: Herd) {
  const byId = new Map(herd.breeders.map((b) => [b.id, b]))
  return herd.rabbits.map((r) => {
    const breeder = r.breederId && byId.get(r.breederId)
    return breeder ? { ...r, breeder: breeder.name, address: breeder.address } : r
  })
}

// Only the save request can contain a single rabbit draft with a blank ID.
export function isHerd(value: unknown, { allowDraft = false } = {}): value is HerdData {
  if (typeof value !== 'object' || !value) return false
  const data = Object.fromEntries(Object.entries(value))
  if (typeof (data.originalXml ?? '') !== 'string') return false
  const breederIds = new Set<string>()
  if (data.breeders !== undefined) {
    if (!Array.isArray(data.breeders)) return false
    for (const breeder of data.breeders) {
      if (
        typeof breeder?.id !== 'string' ||
        !breeder.id ||
        breederIds.has(breeder.id) ||
        typeof breeder.name !== 'string' ||
        !breeder.name.trim() ||
        typeof breeder.address !== 'string'
      )
        return false
      breederIds.add(breeder.id)
    }
  }
  for (const [key, model] of Object.entries({
    rabbits: newAnimal(''),
    litters: {
      id: '',
      sireId: '',
      damId: '',
      born: '',
      bred: '',
      weaned: '',
      numberBorn: '',
      numberWeaned: '',
      notes: '',
    },
    wool: {
      id: '',
      rabbitId: '',
      date: '',
      prime: '',
      grade2: '',
      combings: '',
      bodyWeight: '',
      notes: '',
    },
  })) {
    const seen = new Set()
    if (!Array.isArray(data[key])) return false
    for (const row of data[key]) {
      if (!row || seen.has(row.id)) return false
      if (!row.id && !(allowDraft && key === 'rabbits' && row.id === '')) return false
      seen.add(row.id)
      if (key === 'litters') {
        for (const count of ['numberButchered', 'numberKept'])
          if (row[count] !== undefined && typeof row[count] !== 'string') return false
      }
      if (key === 'rabbits') {
        if (row.breederId !== undefined && !breederIds.has(row.breederId)) return false
        if (row.xmlId !== undefined && typeof row.xmlId !== 'string') return false
        for (const flag of ['sireTextOnly', 'damTextOnly'])
          if (row[flag] !== undefined && typeof row[flag] !== 'boolean') return false
      }
      if (key === 'rabbits' && row.judging !== undefined) {
        const judging = row.judging
        if (!judging || typeof judging !== 'object' || Array.isArray(judging)) return false
        if (Object.values(judging).some((field) => typeof field !== 'string')) return false
      }
      for (const field of Object.keys(model)) {
        if (field === 'points') {
          for (const k of Object.keys(newAnimal('').points))
            if (typeof row.points?.[k] !== 'string') return false
        } else if (typeof row[field] !== 'string') return false
      }
    }
  }
  return true
}
