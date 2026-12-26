import { describe, expect, it } from 'vitest'
import { emptyHerd, newAnimal } from '@rabbitry/core/model'
import { prepare } from './Pedigree'

function rabbit(id: string, name: string, sireId = '', damId = '') {
  return { ...newAnimal(id), tattoo: id, name, sireId, damId }
}

describe('Preparing an IAGARB pedigree', () => {
  it('retains shared ancestors on separate branches and resolves duplicate names by ID', () => {
    const herd = {
      ...emptyHerd(),
      rabbits: [
        rabbit('1', 'Kit', '2', '3'),
        rabbit('2', 'Twin', '4'),
        rabbit('3', 'Twin', '4'),
        rabbit('4', 'Willow'),
      ],
    }
    const result = prepare(herd, '1')!
    expect(result.cycle).toBe(false)
    expect(result.base.ancestors.slice(0, 6).map((a) => a.tattoo)).toEqual([
      '2',
      '3',
      '4',
      '',
      '4',
      '',
    ])
    expect(result.choices.map((r) => r.id)).toEqual(['4'])
  })
  it('stops at a repeated ID, leaving valid branches intact without changing imported links', () => {
    const herd = {
      ...emptyHerd(),
      rabbits: [
        rabbit('1', 'Kit', '2', '3'),
        rabbit('2', 'Ash', '1', '4'),
        rabbit('3', 'Snow', '4', '3'),
        rabbit('4', 'Willow'),
      ],
    }
    const original = structuredClone(herd)
    const result = prepare(herd, '1')!
    expect(result.cycle).toBe(true)
    expect(result.base.ancestors.map((a) => a.tattoo)).toEqual([
      '2',
      '3',
      '',
      '4',
      '4',
      '',
      '',
      '',
      '',
      '',
      '',
      '',
      '',
      '',
    ])
    expect(result.choices.map((r) => r.id)).toEqual(['4'])
    expect(herd).toEqual(original)
  })
  it('keeps ambiguous names as text and fills unique name-only references', () => {
    const herd = {
      ...emptyHerd(),
      rabbits: [
        { ...rabbit('1', 'Kit'), sireName: 'Twin', damName: 'snow' },
        rabbit('2', 'Twin'),
        rabbit('3', ' TWIN '),
        rabbit('4', 'Snow'),
      ],
    }
    const result = prepare(herd, '1')!
    expect(result.base.ancestors[0]).toMatchObject({ name: 'Twin', tattoo: '' })
    expect(result.base.ancestors[1]).toMatchObject({ name: 'Snow', tattoo: '4' })
  })
  it('keeps typed parents as text even when a unique herd name matches', () => {
    const herd = {
      ...emptyHerd(),
      rabbits: [
        {
          ...rabbit('1', 'Kit'),
          sireName: 'Ash',
          sireTextOnly: true,
          damName: 'snow',
          damTextOnly: true,
        },
        rabbit('2', 'Ash', '4'),
        rabbit('3', 'Snow'),
        rabbit('4', 'Basil'),
      ],
    }
    const [sire, dam, grandsire] = prepare(herd, '1')!.base.ancestors
    expect(sire).toMatchObject({ name: 'Ash', tattoo: '' })
    expect(dam).toMatchObject({ name: 'snow', tattoo: '' })
    expect(grandsire).toMatchObject({ name: '' })
  })
  it('never substitutes a matching name for an explicit but missing parent ID', () => {
    const herd = {
      ...emptyHerd(),
      rabbits: [{ ...rabbit('1', 'Kit', '99'), sireName: 'Ash' }, rabbit('2', 'Ash')],
    }
    expect(prepare(herd, '1')!.base.ancestors[0]).toMatchObject({ name: 'Ash', tattoo: '' })
    expect(prepare(herd, '99')).toBeNull()
  })
})
