import { expect, it } from 'vitest'
import { emptyHerd, newAnimal, rabbitsWithBreeders } from '@rabbitry/core/model'
import { mergeBreeders, similarBreeders } from './breederMerge'

const breeder = (name: string, id: string) => ({ name, id, address: 'Address ' + id })

it.each([
  ['Fern-Lane Rabbitry', 'FERN  LANE'],
  ['Fern Lane', 'Fern Laen'],
  ['Fern Lane', 'Fern Lake'],
  ['Fern Lane', 'Fern Lne'],
  ['Fern Lane', 'Fern Lanne'],
  ['Rosa’s Farm', 'Rósas'],
  ['Moss & Meadow', 'Moss and Meadow'],
  ['Fern Lane', 'Fern Lane'],
])('suggests %s and %s even with different addresses', (left, right) => {
  const pair = [breeder(left, 'a'), breeder(right, 'b')]
  expect(similarBreeders(pair, 10)).toEqual([pair])
})

it('ignores empty keys, unrelated farms and short near matches', () => {
  const names = ['---', '...', 'Oak Farm', 'Oaks Farm', 'Spring Farm', 'Green Farm']
  expect(
    similarBreeders(
      names.map((name, i) => breeder(name, String(i))),
      10,
    ),
  ).toEqual([])
})

it('keeps the selected details and moves only the removed breeder’s rabbits, including archived ones', () => {
  const first = breeder('Fern Lane', '1')
  const second = breeder('Fern Lane', '2')
  const third = breeder('Fern-Lane', '3')
  const herd = {
    ...emptyHerd(),
    breeders: [first, second, third],
    rabbits: [
      { ...newAnimal('a'), breederId: '1', area: 'Archived', notes: 'Retain' },
      { ...newAnimal('b'), breederId: '2', sireId: 'a' },
      { ...newAnimal('c'), breederId: '3' },
      newAnimal('d'),
    ],
  }
  const result = mergeBreeders(herd, '2', '1')
  expect(result.breeders).toEqual([second, third])
  expect(result.rabbits).toEqual([{ ...herd.rabbits[0], breederId: '2' }, ...herd.rabbits.slice(1)])
  expect(rabbitsWithBreeders(result)[0].address).toBe(second.address)
  expect(herd.rabbits[0].breederId).toBe('1')
  expect(() => mergeBreeders(herd, '1', '1')).toThrow()
  expect(() => mergeBreeders(herd, 'missing', '1')).toThrow()
  expect(() => mergeBreeders(herd, '1', 'missing')).toThrow()
})

it('shows normalized matches ahead of spelling suggestions within the display limit', () => {
  const a = breeder('Fern Lake', '1')
  const b = breeder('Fern Lane Farm', '2')
  const c = breeder('Fern Lane Farm Rabbitry', '3')
  expect(similarBreeders([a, b, c], 1)).toEqual([[b, c]])
})
