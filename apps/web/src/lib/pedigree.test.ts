import { describe, expect, it } from 'vitest'
import { emptyHerd, newAnimal } from '@rabbitry/core/model'
import { importCsv } from '@rabbitry/core/exchange'
import { preparePedigree } from './pedigree'

function rabbit(id: string, name: string, sireId = '', damId = '') {
  return { ...newAnimal(id), tattoo: id, name, sireId, damId }
}

describe('Preparing a pedigree', () => {
  it('uses current breeder details for the rabbit and its ancestors', () => {
    const herd = {
      ...emptyHerd(),
      breeders: [{ id: '1', name: 'East Farm', address: 'Salem, OR' }],
      rabbits: [
        { ...rabbit('1', 'Kit', '2'), breederId: '1' },
        { ...rabbit('2', 'Ash'), breederId: '1' },
      ],
    }
    const { pedigree } = preparePedigree(herd, '1')!
    expect(pedigree.rabbit).toMatchObject({ breeder: 'East Farm', address: 'Salem, OR' })
    expect(pedigree.ancestors[0].breeder).toBe('East Farm')
  })

  it('uses farm details only for the subject when breeder information is entirely absent', () => {
    const farm = { farmName: 'Pine Hill', farmAddress: '12 Farm Lane' }
    const herd = {
      ...emptyHerd(),
      rabbits: [
        rabbit('1', 'Kit', '2'),
        { ...rabbit('2', 'Ash'), breeder: 'Other Farm' },
        { ...rabbit('3', 'Ivy'), address: 'Original address' },
      ],
    }
    const { pedigree } = preparePedigree(herd, '1', farm)!
    expect(pedigree.rabbit).toMatchObject({ breeder: 'Pine Hill', address: '12 Farm Lane' })
    expect(pedigree.ancestors[0].breeder).toBe('Other Farm')
    expect(preparePedigree(herd, '1')!.pedigree.rabbit).toMatchObject({ breeder: '', address: '' })
    expect(preparePedigree(herd, '2', farm)!.pedigree.rabbit).toMatchObject({
      breeder: 'Other Farm',
      address: '',
    })
    expect(preparePedigree(herd, '3', farm)!.pedigree.rabbit).toMatchObject({
      breeder: '',
      address: 'Original address',
    })
  })

  it('uses the linked rabbit’s tree details even when parent names match', () => {
    const herd = {
      ...emptyHerd(),
      rabbits: [
        { ...rabbit('1', 'Kit', '2'), sex: 'female' as const, breed: 'Satin', weight: '1250' },
        {
          ...rabbit('2', 'Ash'),
          color: 'Blue',
          weight: '2900',
          dob: '2022-03-24',
          registration: 'A23',
        },
        { ...rabbit('3', 'Ash'), color: 'White', weight: '3200' },
      ],
    }
    const { pedigree } = preparePedigree(herd, '1')!
    expect(pedigree.rabbit).toMatchObject({ gender: 'Doe', breed: 'Satin', weight: '1250' })
    expect(pedigree.ancestors[0]).toMatchObject({
      name: 'Ash',
      tattoo: '2',
      color: 'Blue',
      weight: '2900',
      dob: '03/24/2022',
      registration: 'A23',
    })
    expect(pedigree.ancestors[1]).toMatchObject({ name: '', registration: '', weight: '' })
  })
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
  it('keeps all four grandparent names when linked records have incomplete details', () => {
    const herd = importCsv(
      [
        'Id,Name,Fatherid,Motherid,Father,Mother,Registration,Group',
        '1,Kit,2,3,,,,',
        '2,Buck,4,5,Alder,Birch,,',
        '3,Doe,6,7,Old name,Dahlia,,',
        '4,,8,,,,,Arch._I:Pedigrees',
        '5,,,,,,B05,Arch._I:Pedigrees',
        '6,Cedar,,,,,C06,',
        '7,Dahlia,,,,,D07,',
        '8,Oak,,,,,,',
      ].join('\n'),
    )
    const { pedigree, cycle } = preparePedigree(herd, '1')!
    expect(cycle).toBe(false)
    // IAGARB rows S. Sire, S. Dam, D. Sire, D. Dam and the first great-grandsire.
    expect(pedigree.ancestors.slice(2, 7)).toMatchObject([
      { name: 'Alder', tattoo: '' },
      { name: 'Birch', tattoo: 'B05' },
      { name: 'Cedar', tattoo: 'C06' },
      { name: 'Dahlia', tattoo: 'D07' },
      { name: 'Oak' },
    ])
    expect(herd.rabbits[3]!.name).toBe('')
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
