import { emptyPoints, type Rabbit } from '@pedigree/iagarb'
export interface Animal extends Rabbit {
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
export const label = (r: Animal) => r.name || r.tattoo || 'Rabbit #' + r.id
