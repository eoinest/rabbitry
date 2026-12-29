import { expect, it } from 'vitest'
import { newAnimal, type Animal } from './model'
import { linkOffspring, parentMatches } from './parentMatches'

const parent: Animal = {
  ...newAnimal('p'),
  name: 'Basil',
  tattoo: 'FL01',
  sex: 'male',
  dob: '2023-04-12',
}
const child: Animal = {
  ...newAnimal('c'),
  sireName: '  basil ',
  sireTextOnly: true,
  damName: 'fl01',
  damTextOnly: true,
}

it('uses the correct role, ignores whitespace and case, and never guesses from partial text', () => {
  expect(parentMatches([child], parent)).toMatchObject([{ field: 'name' }])
  expect(parentMatches([child], { ...parent, sex: 'female' })).toMatchObject([{ field: 'tattoo' }])
  expect(parentMatches([child], { ...parent, sex: '' })).toEqual([])
  expect(parentMatches([child], { ...parent, name: 'Bas' })).toEqual([])
  expect(parentMatches([{ ...child, sireName: '  ' }], { ...parent, name: '' })).toEqual([])
})

it('excludes linked parents, import hints, impossible dates, and circular ancestry', () => {
  const ancestor = { ...child, id: 'a', sireId: child.id }
  const draft = { ...parent, id: '', damId: ancestor.id }
  expect(parentMatches([child, ancestor], draft)).toEqual([])
  for (const changes of [
    { sireId: 'other' },
    { damId: parent.id },
    { sireTextOnly: undefined },
    { id: parent.id },
    { dob: parent.dob },
    { dob: '2020-04-12' },
  ]) {
    expect(parentMatches([{ ...child, ...changes }], parent)).toEqual([])
  }
})

it('links only selected entries and rejects invalid selections without partial changes', () => {
  const sibling = { ...child, id: 's', sireName: 'FL01' }
  const rabbits = [parent, child, sibling]
  expect(linkOffspring(rabbits, parent.id, ['c', 'missing'])).toBeNull()
  const updated = linkOffspring(rabbits, parent.id, ['c'])
  expect(updated).toEqual([
    parent,
    { ...child, sireId: 'p', sireName: '', sireTextOnly: undefined },
    sibling,
  ])
  expect(child.sireId).toBe('')
})
