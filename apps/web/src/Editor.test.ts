import { describe, expect, it } from 'vitest'
import { emptyHerd, newAnimal, type Animal, type Litter } from '@rabbitry/core/model'
import { rabbitDescriptions } from './ParentPicker'
import { blank, descendants, validate } from './Editor'

const sire: Animal = { ...newAnimal('1'), name: 'Ash', sex: 'male', dob: '2020-01-01' }
const doe: Animal = {
  ...newAnimal('2'),
  name: 'Snow',
  sex: 'female',
  dob: '2021-01-01',
  sireId: '1',
}
const kit: Animal = { ...newAnimal('3'), name: 'Pearl', dob: '2022-01-01', damId: '2', sireId: '4' }
const herd = { ...emptyHerd(), rabbits: [sire, doe, kit] }

describe('Herd editor', () => {
  it('keeps a new rabbit unidentified until save without matching empty parent links', () => {
    const draft = newAnimal('')
    expect(blank(herd, 'rabbits')).toEqual(draft)
    expect(
      validate({ ...draft, name: 'June', dob: '2025-01-01', sex: 'female' }, draft, herd, true),
    ).toBe('')
    expect(blank(herd, 'litters').id).toBe('1')
  })
  it('keeps duplicate and unnamed rabbits selectable without displaying IDs', () => {
    const choices = rabbitDescriptions([sire, { ...sire, id: 'other' }, newAnimal('missing')])
    expect(new Set(choices.values()).size).toBe(3)
    expect(choices.get('1')).toBe('Ash')
    expect(choices.get('other')).toBe('Ash · 2020-01-01')
    expect(choices.get('missing')).toBe('Unnamed rabbit')
  })
  it('excludes the subject and descendants from parent choices, including in a loop', () => {
    const unrelated = newAnimal('5')
    expect(descendants([...herd.rabbits, unrelated], '1')).toEqual(new Set(['1', '2', '3']))
    const loop = [{ ...sire, sireId: '3' }, doe, kit]
    expect(descendants(loop, '2')).toEqual(new Set(['1', '2', '3']))
  })
  it('accepts a tattoo without a name while rejecting an unidentified new animal', () => {
    const draft = newAnimal('8')
    expect(validate(draft, draft, herd, true)).toMatch(/name or tattoo/i)
    expect(validate({ ...draft, tattoo: 'F8' }, draft, herd, true)).toBe('')
  })
  it('checks birth dates against both parents and offspring', () => {
    expect(validate({ ...doe, dob: sire.dob }, doe, herd, false)).toMatch(/parent/i)
    expect(validate({ ...sire, dob: kit.dob }, sire, herd, false)).toMatch(/offspring/i)
    expect(validate({ ...doe, dob: '2021-05-09' }, doe, herd, false)).toBe('')
  })
  it('rejects conflicting parent roles', () => {
    expect(validate({ ...doe, damId: sire.id }, doe, herd, false)).toMatch(/different rabbits/i)
    expect(validate({ ...sire, sex: 'female' }, sire, herd, false)).toMatch(/parent link/i)
  })
  it('permits unrelated edits when an existing import has a bad birth date', () => {
    const imported = { ...doe, dob: '2019-01-01' }
    expect(validate({ ...imported, notes: 'Check birth record' }, imported, herd, false)).toBe('')
  })
  it('checks litter chronology on creation and preserves existing anomalies during unrelated edits', () => {
    const litter: Litter = {
      id: '1',
      sireId: '',
      damId: '2',
      bred: '',
      born: '',
      weaned: '',
      notes: '',
      numberBorn: '',
      numberWeaned: '',
    }
    expect(validate(litter, litter, herd, true)).toMatch(/breeding or birth date/i)
    const born = { ...litter, born: '2023-02-01' }
    expect(validate({ ...born, bred: '2023-03-01' }, litter, herd, true)).toMatch(/breeding/i)
    const imported = { ...born, weaned: '2023-01-01' }
    expect(validate(imported, litter, herd, true)).toMatch(/weaning/i)
    expect(validate({ ...imported, notes: 'Review' }, imported, herd, false)).toBe('')
  })
})
