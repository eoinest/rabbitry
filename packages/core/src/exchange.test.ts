// @vitest-environment jsdom
import { expect, it } from 'vitest'
import { parseKinTrackCsv } from '@pedigree/iagarb'
import { isHerd, rabbitsWithBreeders, remapRabbitIds } from './model'
import { appendHerd, exportCsv, exportXml, importCsv, importXml } from './exchange'

const xml = `<ExportedData>
  <Animals>
    <Record><CID>8</CID><Name>Willow&amp;apos;s Clover</Name><Ear_Num>007</Ear_Num>
      <Storage_Area>Active_II:Other</Storage_Area><Sex>Doe</Sex><DOB>0100-01-01</DOB>
      <SireKey>9</SireKey><Custom><Info>preserved</Info></Custom>
      <XMLData>&lt;History&gt;T1&lt;/History&gt;</XMLData>
    </Record>
    <Record><CID>9</CID><Ear_Num>J5</Ear_Num><Sex>Buck</Sex><Storage_Area>Arch._I:Pedigrees</Storage_Area></Record>
  </Animals>
  <Contacts><Record><Categories><Cats><Cat>Test</Cat></Cats></Categories></Record></Contacts>
  <Journal><Record><ID>23</ID><TEXTENTRY>Test</TEXTENTRY></Record></Journal>
  <Litters><Record><ID>3</ID><DAMIDKEY>8</DAMIDKEY><DATEBRED>0100-01-01</DATEBRED><NUMBERBORN>0</NUMBERBORN></Record></Litters>
  <Wool>
    <Record><WID>2</WID><CID>-8</CID><PRIME>47</PRIME><XMLDATA>&lt;Extra/&gt;</XMLDATA></Record>
    <Record><WID>3</WID><CID>0</CID></Record>
  </Wool>
</ExportedData>`

it('retains unknown and nested source data across edits', () => {
  const herd = importXml(xml)
  expect(herd.rabbits).toHaveLength(2)
  expect(herd.rabbits[0]).toMatchObject({
    name: "Willow's Clover",
    sireId: '9',
    dob: '',
    tattoo: '007',
  })
  herd.rabbits[0]!.name = 'A & B <C>'
  const updated = exportXml(herd)
  for (const fragment of [
    '<Custom><Info>preserved',
    '<Cat>Test',
    '<TEXTENTRY>Test',
    '&lt;History&gt;',
    '<CID>-8</CID>',
    '<CID>0</CID>',
    '<NUMBERBORN>0</NUMBERBORN>',
    'Active_II:Other',
    '<DOB>0100-01-01</DOB>',
  ]) {
    expect(updated).toContain(fragment)
  }
  expect(importXml(updated)).toEqual({ ...herd, originalXml: updated })
})

it('rejects bad XML and ambiguous keys before a save', () => {
  for (const text of [
    '<a>',
    '<ExportedData/>',
    '<!DOCTYPE x>' + xml,
    xml.replace('<CID>9', '<CID>8'),
  ]) {
    expect(() => importXml(text)).toThrow()
  }
})

it('returns the original XML without rewriting untouched files', () => {
  const herd = importXml(xml)
  expect(exportXml(herd)).toBe(xml)
  expect(herd.wool.map((row) => row.rabbitId)).toEqual(['-8', '0'])
  expect(herd.litters[0]).toMatchObject({ numberBorn: '0', bred: '' })
})

it('preserves litter counts missing from older backups until explicitly cleared', () => {
  const source = xml.replace('</NUMBERBORN>', '</NUMBERBORN><NUMBERKEPT>2</NUMBERKEPT>')
  const herd = importXml(source)
  delete herd.litters[0]!.numberKept
  expect(exportXml(herd)).toBe(source)
  herd.litters[0]!.numberKept = ''
  expect(exportXml(herd)).not.toContain('NUMBERKEPT')
})

it('exports additions and removals by ID without merging repeated names', () => {
  const herd = importXml(xml)
  herd.rabbits.push({ ...herd.rabbits[0]!, id: '11', dob: '2024-12-09' })
  herd.litters[0]!.numberWeaned = '3'
  herd.litters[0]!.numberButchered = '0'
  herd.litters[0]!.numberKept = '2'
  herd.wool.shift()
  herd.wool[0]!.rabbitId = '11'
  const updated = exportXml(herd)
  expect(importXml(updated)).toEqual({ ...herd, originalXml: updated })
})

it('exports Kintraks CSV for both apps and keeps unnamed animals', () => {
  const herd = importXml(xml)
  herd.rabbits[0]!.name = 'A, "B"'
  herd.rabbits[0]!.notes = 'Some\nnotes'
  const exported = exportCsv(herd)
  expect(parseKinTrackCsv(exported)).toHaveLength(2)
  expect(importCsv(exported).rabbits).toEqual(herd.rabbits)
  expect(importCsv('Id,Name,Registration\n1,,013').rabbits[0]).toMatchObject({
    name: '',
    tattoo: '013',
  })
})

it('preserves manually entered parent names through XML and CSV', () => {
  const herd = importXml(xml)
  const rabbit = herd.rabbits[1]!
  rabbit.sireName = 'Buck #12'
  rabbit.sireTextOnly = true
  rabbit.damName = "Willow's Clover"
  rabbit.damTextOnly = true
  expect(importXml(exportXml(herd)).rabbits).toEqual(herd.rabbits)
  const csv = exportCsv(herd)
  expect(csv).toContain('RabbitTree unnamed')
  expect(importCsv(csv).rabbits).toEqual(herd.rabbits)
  expect(importCsv(csv.replaceAll('RabbitTree ', 'Rabbitry ')).rabbits).toEqual(herd.rabbits)
})

it('escapes formulas in spreadsheet output', () => {
  const herd = importXml(xml)
  herd.rabbits[0]!.notes = ' =1+1'
  herd.rabbits[0]!.name = "'-Clover"
  const csv = exportCsv(herd)
  expect(csv).toContain("' =1+1")
  expect(importCsv(csv).rabbits[0]).toMatchObject({ name: "'-Clover", notes: '=1+1' })
})

// Optional local test for larger exports. Keep all personal data outside the repository.
it.skipIf(!process.env.RABBITRY_XML)(
  'round trips a private XML fixture',
  async () => {
    const { readFileSync } = await import('node:fs')
    const content = readFileSync(process.env.RABBITRY_XML!, 'utf8')
    const herd = importXml(content)
    const { rabbits, litters, wool } = herd
    console.log({
      rabbits: rabbits.length,
      litters: litters.length,
      wool: wool.length,
      unnamed: rabbits.filter((r) => !r.name).length,
    })
    expect(exportXml(herd) === content).toBe(true)
    rabbits[0]!.notes = 'Private fixture edit'
    const edited = exportXml(herd)
    const updated = importXml(edited)
    const parse = (xml: string) => new DOMParser().parseFromString(xml, 'application/xml')
    const original = parse(content)
    const changed = parse(edited)
    for (const name of ['Contacts', 'Journal', 'Litters', 'Wool']) {
      const before = original.querySelector(name)
      const after = changed.querySelector(name)
      expect(before ? before.isEqualNode(after) : !after).toBe(true)
    }
    expect(
      JSON.stringify({ ...updated, originalXml: null }) ===
        JSON.stringify({ ...herd, originalXml: null }),
    ).toBe(true)
    expect(importCsv(exportCsv(herd)).rabbits.length).toBe(rabbits.length)
  },
  30000,
)

it('preserves journal entries when the last animal is deleted', () => {
  const source =
    '<ExportedData><Animals><Record><CID>1</CID><Name>Hazel</Name></Record></Animals><Journal><Record><ID>6</ID></Record></Journal></ExportedData>'
  const herd = importXml(source)
  herd.rabbits = []
  const out = exportXml(herd)
  expect(out).not.toContain('Hazel')
  expect(out).toContain('<Journal>')
  expect(importXml(out).rabbits).toEqual([])
  expect(() => importXml('<ExportedData><Animals><Bad/></Animals></ExportedData>')).toThrow()
})

it('keeps judging information in RabbitTree XML and CSV exports', () => {
  const herd = importXml(xml)
  const judging = { judge: 'Finch', evaluationDate: '2026-05-07', comments: 'Even & dense' }
  herd.rabbits[0]!.judging = judging
  expect(importXml(exportXml(herd)).rabbits[0]?.judging).toEqual(judging)
  expect(importCsv(exportCsv(herd)).rabbits[0]?.judging).toEqual(judging)
})

it('uses source CIDs for XML after remapping rabbit, litter and wool links', () => {
  const source = xml.replace('<CID>0</CID>', '<CID>9</CID>')
  const herd = importXml(source)
  for (const r of herd.rabbits) r.xmlId = r.id
  const saved = remapRabbitIds(
    herd,
    new Map([
      ['8', 'new-doe'],
      ['9', 'new-buck'],
    ]),
  )
  expect(saved.rabbits[0].sireId).toBe('new-buck')
  expect(saved.litters[0].damId).toBe('new-doe')
  expect(saved.wool.map((w) => w.rabbitId)).toEqual(['-8', 'new-buck'])
  expect(exportXml(saved)).toBe(source)
  saved.rabbits[0].name = 'Fern'
  saved.wool[0].rabbitId = 'new-doe'
  const edited = exportXml(saved)
  expect(edited).toContain('<Custom><Info>preserved</Info></Custom>')
  expect(edited).not.toContain('new-')
  const result = importXml(edited)
  expect(result.rabbits[0]).toMatchObject({ id: '8', name: 'Fern', sireId: '9' })
  expect(result.wool[0].rabbitId).toBe('8')
})

it('links matching breeder details and keeps same-name breeders at different addresses distinct', () => {
  const herd = importCsv(
    'Id,Name,Breeder,address\n1,Fern,Hill Farm,1 East Road\n2,Ash,Hill Farm,1 East Road\n3,Ivy,Hill Farm,2 West Road\n4,Kit,,Unattributed',
  )
  expect(herd.breeders).toHaveLength(2)
  const [east, west] = herd.breeders
  expect(herd.rabbits.map((r) => r.breederId)).toEqual([east.id, east.id, west.id, undefined])
  expect(herd.rabbits[3].address).toBe('Unattributed')
  east.name = 'East Farm'
  east.address = '33 Main St\nSalem, OR'
  for (const result of [importCsv(exportCsv(herd)), importXml(exportXml(herd))]) {
    expect(result.breeders).toEqual(herd.breeders)
    const rabbits = rabbitsWithBreeders(result)
    expect(rabbits[1]).toMatchObject({ breeder: east.name, address: east.address })
    expect(rabbits[2]).toMatchObject({ breeder: west.name, address: west.address })
    expect(result.rabbits[3].address).toBe('Unattributed')
  }
})

it('preserves original breeder fields until an edit and updates linked records on export', () => {
  const source = xml.replaceAll(
    '<Sex>',
    '<Breeder1>Fern Lane</Breeder1><Breeder2>Salem</Breeder2><Sex>',
  )
  const herd = importXml(source)
  expect(herd.breeders).toHaveLength(1)
  expect(exportXml(herd)).toBe(source)
  herd.breeders[0].address = 'Portland'
  const edited = exportXml(herd)
  expect(edited.match(/<Breeder2>Portland<\/Breeder2>/g)).toHaveLength(2)
  expect(edited).toContain('<Custom><Info>preserved')
})

it('adds CSV records without overwriting breeders or linking missing parents across herds', () => {
  const current = importCsv('Id,Name,Fatherid,Breeder,address\n1,Hazel,2,Farm,East')
  const incoming = importCsv(
    'Id,Name,Fatherid,Breeder,address\n1,Ash,,Farm,West\n2,Kit,1,Farm,East\n3,Ivy,4,,',
  )
  incoming.breeders.push({ id: '3', name: 'Unused', address: '' })
  const combined = appendHerd(current, incoming)
  expect(isHerd(combined)).toBe(true)
  const [hazel, ash, kit, ivy] = combined.rabbits
  expect(hazel).toEqual(current.rabbits[0])
  expect(kit.sireId).toBe(ash.id)
  expect(kit.breederId).toBe(hazel.breederId)
  expect(combined.breeders).toHaveLength(3)
  expect(combined.breeders[2].name).toBe('Unused')
  expect(rabbitsWithBreeders(combined)[1].address).toBe('West')
  for (const missing of [hazel.sireId, ivy.sireId]) {
    expect(combined.rabbits.some((r) => r.id === missing)).toBe(false)
  }
})

it('appends XML-backed backups with overlapping source IDs and preserves both sets of custom fields', () => {
  const original = importXml(xml)
  for (const r of original.rabbits) r.xmlId = r.id
  const current = remapRabbitIds(
    original,
    new Map([
      ['8', 'doe'],
      ['9', 'buck'],
    ]),
  )
  const backup = importXml(
    xml
      .replace('preserved', 'incoming')
      .replace('Test</TEXTENTRY>', 'New note</TEXTENTRY>')
      .replace('<CID>0', '<CID>9'),
  )
  for (const r of backup.rabbits) r.xmlId = r.id
  const saved = remapRabbitIds(
    backup,
    new Map([
      ['8', 'doe'],
      ['9', 'buck'],
    ]),
  )
  const merged = appendHerd(current, saved)
  expect(isHerd(merged)).toBe(true)
  expect(merged.rabbits.slice(0, 2)).toEqual(current.rabbits)
  const [, , doe, buck] = merged.rabbits
  expect(doe.sireId).toBe(buck.id)
  expect(merged.litters[1].damId).toBe(doe.id)
  expect(merged.wool[3].rabbitId).toBe(buck.id)
  expect(merged.wool[2].rabbitId).toBe('-8')
  doe.name = 'Indigo'
  const output = exportXml(merged)
  const roundTrip = importXml(output)
  expect(roundTrip.rabbits).toHaveLength(4)
  expect(roundTrip.litters).toHaveLength(2)
  expect(roundTrip.wool).toHaveLength(4)
  expect(roundTrip.rabbits[2]).toMatchObject({ name: 'Indigo', sireId: buck.id })
  expect(roundTrip.wool[3].rabbitId).toBe(buck.id)
  const doc = new DOMParser().parseFromString(output, 'application/xml')
  expect(Array.from(doc.querySelectorAll('Animals Info'), (el) => el.textContent)).toEqual([
    'preserved',
    'incoming',
  ])
  expect(Array.from(doc.querySelectorAll('Journal TEXTENTRY'), (el) => el.textContent)).toEqual([
    'Test',
    'New note',
  ])
})
