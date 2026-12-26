export const POINT_KEYS = ['w', 'b', 'd', 'e', 't', 'f', 'c', 'total'] as const
export type PointKey = (typeof POINT_KEYS)[number]
export type Points = Record<PointKey, string>

/** One animal as read from a KinTrack export. */
export interface Rabbit {
  id: string
  name: string
  callName: string
  color: string
  breed: string
  sex: 'male' | 'female' | ''
  dob: string
  tattoo: string
  weight?: string
  registration?: string
  breeder: string
  owner: string
  address: string
  sireId: string
  damId: string
  sireName: string
  damName: string
  gwAw: string
  points: Points
}

export interface PedigreeRabbit {
  name: string
  tattoo: string
  breeder: string
  breed: string
  color: string
  dob: string
  weight: string
  registration: string
}

export interface Ancestor extends PedigreeRabbit {
  gwAw: string
  points: Points
}

export const ANCESTOR_SLOTS = [
  { key: 'S', label: 'Sire' },
  { key: 'D', label: 'Dam' },
  { key: 'SS', label: 'S. Sire' },
  { key: 'SD', label: 'S. Dam' },
  { key: 'DS', label: 'D. Sire' },
  { key: 'DD', label: 'D. Dam' },
  { key: 'SSS', label: 'S. Gr. Sire' },
  { key: 'SSD', label: 'S. Gr. Dam' },
  { key: 'SDS', label: 'S. Gr. Sire' },
  { key: 'SDD', label: 'S. Gr. Dam' },
  { key: 'DSS', label: 'D. Gr. Sire' },
  { key: 'DSD', label: 'D. Gr. Dam' },
  { key: 'DDS', label: 'D. Gr. Sire' },
  { key: 'DDD', label: 'D. Gr. Dam' },
] as const

export type WoolRow = [first: string, second: string, third: string, total: string]

/** Shared data for the horizontal tree and IAGARB form. */
export interface Pedigree {
  secretary: string
  rabbit: PedigreeRabbit & {
    gender: string
    address: string
    signature: string
  }
  /** Same order as ANCESTOR_SLOTS. */
  ancestors: Ancestor[]
  judging: {
    evaluationDate: string
    ageAtJudging: string
    shearingDate: string
    judge: string
    location: string
    comments: string
  }
  results: Points
  wool: {
    crimp: string
    crimpDistribution: string
    colorSaturation: string
    gw: WoolRow
    aw: WoolRow
    weightAfterShearing: string
    performance: string
  }
}

export const emptyPoints = (): Points => ({
  w: '',
  b: '',
  d: '',
  e: '',
  t: '',
  f: '',
  c: '',
  total: '',
})

export const emptyAncestor = (): Ancestor => ({
  name: '',
  tattoo: '',
  breeder: '',
  breed: '',
  color: '',
  dob: '',
  weight: '',
  registration: '',
  gwAw: '',
  points: emptyPoints(),
})
