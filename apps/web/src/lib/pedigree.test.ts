import { describe, expect, it } from 'vitest'
import { emptyHerd, newAnimal } from '@rabbitry/core/model'
import { preparePedigree } from './pedigree'

function rabbit(id: string, name: string, sireId = '', damId = '') {
  return { ...newAnimal(id), tattoo: id, name, sireId, damId }
}

describe('Preparing an IAGARB pedigree', () => {
  it('uses the saved evaluation and points for the downloaded pedigree', () => {
    const subject = {
      ...rabbit('1', 'Poppy'),
      judging: {
        evaluationDate: '2026-05-07',
        shearingDate: '2026-02-01',
        judge: 'Finch',
        comments: 'Even wool',
      },
    }
    subject.points.total = '91'
    const { pedigree } = preparePedigree({ ...emptyHerd(), rabbits: [subject] }, '1')!
    expect(pedigree.judging).toEqual({
      evaluationDate: '05/07/2026',
      shearingDate: '02/01/2026',
      judge: 'Finch',
      comments: 'Even wool',
      ageAtJudging: '',
      location: '',
    })
    expect(pedigree.results.total).toBe('91')
  })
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
    const result = preparePedigree(herd, '1')!
    expect(result.cycle).toBe(false)
    expect(result.pedigree.ancestors.slice(0, 6).map((a) => a.tattoo)).toEqual([
      '2',
      '3',
      '4',
      '',
      '4',
      '',
    ])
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
    const result = preparePedigree(herd, '1')!
    expect(result.cycle).toBe(true)
    expect(result.pedigree.ancestors.map((a) => a.tattoo)).toEqual([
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
    const result = preparePedigree(herd, '1')!
    expect(result.pedigree.ancestors[0]).toMatchObject({ name: 'Twin', tattoo: '' })
    expect(result.pedigree.ancestors[1]).toMatchObject({ name: 'Snow', tattoo: '4' })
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
    const [sire, dam, grandsire] = preparePedigree(herd, '1')!.pedigree.ancestors
    expect(sire).toMatchObject({ name: 'Ash', tattoo: '' })
    expect(dam).toMatchObject({ name: 'snow', tattoo: '' })
    expect(grandsire).toMatchObject({ name: '' })
  })
  it('never substitutes a matching name for an explicit but missing parent ID', () => {
    const herd = {
      ...emptyHerd(),
      rabbits: [{ ...rabbit('1', 'Kit', '99'), sireName: 'Ash' }, rabbit('2', 'Ash')],
    }
    expect(preparePedigree(herd, '1')!.pedigree.ancestors[0]).toMatchObject({
      name: 'Ash',
      tattoo: '',
    })
    expect(preparePedigree(herd, '99')).toBeNull()
  })
})
