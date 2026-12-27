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

export interface Animal extends Rabbit {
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
export interface Herd {
  rabbits: Animal[]
  litters: Litter[]
  wool: Wool[]
  originalXml?: string
}
export const emptyHerd = (): Herd => ({ rabbits: [], litters: [], wool: [] })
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
export type Kind = 'rabbits' | 'litters' | 'wool'
export const archived = (r: Animal) => /^arch/i.test(r.area)
export const label = (r: Animal) => r.name || r.tattoo || 'Unnamed rabbit'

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

// Only the save request can contain a single rabbit draft with a blank ID.
export function isHerd(value: unknown, { allowDraft = false } = {}): value is Herd {
  if (typeof value !== 'object' || !value) return false
  const data = Object.fromEntries(Object.entries(value))
  if (typeof (data.originalXml ?? '') !== 'string') return false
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
      if (key === 'rabbits') {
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
