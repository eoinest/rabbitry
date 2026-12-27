import { parseCsv, parseKinTrackCsv, emptyPoints, POINT_KEYS } from '@pedigree/iagarb'
import {
  newAnimal,
  breederKey,
  linkBreeders,
  rabbitsWithBreeders,
  type HerdData,
  remapRabbitIds,
  label,
  judgingFields,
  judgingKeys,
  type Herd,
  type Animal,
  type Litter,
  type Wool,
} from './model'

function parse(text: string) {
  if (/<!DOCTYPE/i.test(text)) throw new Error('XML with a document type is unsupported.')
  const doc = new DOMParser().parseFromString(text, 'application/xml')
  if (
    doc.getElementsByTagName('parsererror').length ||
    doc.documentElement.tagName !== 'ExportedData'
  ) {
    throw new Error('Choose a Rabbit Register XML export with an ExportedData root.')
  }
  return doc.documentElement
}

function child(node: Element, name: string) {
  return Array.from(node.children).find((el) => el.tagName === name)
}

function append(node: Element, name: string) {
  return node.appendChild(node.ownerDocument.createElement(name))
}

// Some versions escape apostrophes and quotes twice. Decode just one more
// layer for display, leaving the original source intact for the next export.
const entities: Record<string, string> = { apos: "'", quot: '"', amp: '&', lt: '<', gt: '>' }
function fields(record: Element) {
  const values = new Map(
    Array.from(record.children, (f) => [f.tagName, f.textContent?.trim() ?? '']),
  )
  return (tag: string) =>
    (values.get(tag) ?? '').replace(/&(apos|quot|amp|lt|gt);/g, (_, key: string) => entities[key]!)
}

function date(text: string) {
  return text === '0100-01-01' ? '' : text
}

function records(root: Element, section: string) {
  return Array.from(root.children)
    .filter((el) => el.tagName === section)
    .flatMap((container) => Array.from(container.children).filter((el) => el.tagName === 'Record'))
}

function unique(rows: { id: string }[], label: string) {
  const ids = new Set<string>()
  for (const { id } of rows) {
    if (!id || ids.has(id))
      throw new Error(`Missing or repeated ID in ${label}. Check the file before importing.`)
    ids.add(id)
  }
}

function validate(herd: HerdData) {
  if (!herd.rabbits.length && !herd.originalXml) throw new Error('No rabbits found in this file.')
  unique(herd.rabbits, 'rabbits')
  unique(herd.litters, 'litters')
  unique(herd.wool, 'wool')
  return linkBreeders(herd)
}

// Patch only edited fields. This preserves original identifiers, date
// sentinels, unknown subtrees, source-specific categories and custom fields.
function sync<T extends { id: string }>(
  root: Element,
  section: string,
  rows: T[],
  read: (record: Element) => T,
  write: (row: T) => Record<string, string | undefined>,
) {
  let changed = false
  const previous = new Map(
    records(root, section).map((node) => {
      const model = read(node)
      return [model.id, { node, before: write(model) }] as const
    }),
  )
  for (const row of rows) {
    const old = previous.get(row.id)
    previous.delete(row.id)
    const node = old?.node ?? append(child(root, section) ?? append(root, section), 'Record')
    for (const [tag, value] of Object.entries(write(row))) {
      // Older backups can omit fields that still exist in the retained XML.
      if (value === undefined || value === (old?.before[tag] ?? '')) continue
      changed = true
      const existing = child(node, tag)
      if (value === '') existing?.remove()
      else
        (existing ?? append(node, tag)).textContent = value.replace(
          /&(?=(?:apos|quot|amp|lt|gt);)/g,
          '&amp;',
        )
    }
  }
  for (const { node } of previous.values()) node.remove()
  return changed || previous.size > 0
}

function csvLine(values: string[]) {
  return values.map((value) => '"' + value.replaceAll('"', '""') + '"').join(',')
}

function readJudging(get: (key: keyof typeof judgingFields) => string) {
  const entries = judgingKeys.map((key) => [key, get(key)]).filter(([, value]) => value)
  return entries.length ? { judging: Object.fromEntries(entries) } : {}
}

function readAnimal(node: Element): Animal {
  const get = fields(node)
  const points = emptyPoints()
  for (const key of POINT_KEYS) points[key] = get('RabbitryPoint_' + key)
  return {
    id: get('CID'),
    name: get('Name'),
    tattoo: get('Ear_Num'),
    breed: get('Breed'),
    color: get('Variety'),
    sex: get('Sex') === 'Buck' ? 'male' : get('Sex') === 'Doe' ? 'female' : '',
    area: get('Storage_Area') || 'Active_I:Active',
    dob: date(get('DOB')),
    sireId: get('SireKey'),
    damId: get('DamKey'),
    breeder: get('Breeder1'),
    address: get('Breeder2'),
    weight: get('Weight'),
    registration: get('Reg_'),
    notes: get('Comments'),
    died: date(get('DOD')),
    sold: date(get('DateSold')),
    callName: get('RabbitryCallName'),
    owner: get('RabbitryOwner'),
    sireName: get('RabbitrySireName'),
    damName: get('RabbitryDamName'),
    sireTextOnly: get('RabbitrySireTextOnly') === 'yes' || undefined,
    damTextOnly: get('RabbitryDamTextOnly') === 'yes' || undefined,
    gwAw: get('RabbitryGwAw'),
    points,
    ...readJudging((key) => get('RabbitryJudging_' + key)),
  }
}

// Keep fields unique to Kintraks in explicitly named extension tags.
function writeAnimal(r: Animal) {
  return {
    CID: r.id,
    Breed: r.breed,
    Storage_Area: r.area,
    Ear_Num: r.tattoo,
    Name: r.name,
    Sex: r.sex === 'male' ? 'Buck' : r.sex === 'female' ? 'Doe' : '?',
    Variety: r.color,
    DOB: r.dob,
    DOBTag: r.dob ? '=' : '',
    SireKey: r.sireId,
    DamKey: r.damId,
    Breeder1: r.breeder,
    Breeder2: r.address,
    Weight: r.weight,
    Reg_: r.registration,
    Comments: r.notes,
    DOD: r.died,
    DODTag: r.died ? '=' : '',
    DateSold: r.sold,
    RabbitryCallName: r.callName,
    RabbitryOwner: r.owner,
    RabbitrySireName: r.sireName,
    RabbitryDamName: r.damName,
    RabbitrySireTextOnly: r.sireTextOnly ? 'yes' : '',
    RabbitryDamTextOnly: r.damTextOnly ? 'yes' : '',
    RabbitryGwAw: r.gwAw,
    ...Object.fromEntries(POINT_KEYS.map((key) => ['RabbitryPoint_' + key, r.points[key]])),
    ...Object.fromEntries(
      judgingKeys.map((key) => ['RabbitryJudging_' + key, r.judging?.[key] ?? '']),
    ),
  }
}

function readLitter(node: Element): Litter {
  const get = fields(node)
  return {
    id: get('ID'),
    sireId: get('SIREIDKEY'),
    damId: get('DAMIDKEY'),
    bred: date(get('DATEBRED')),
    born: date(get('DATEBORN')),
    weaned: date(get('DATEWEANED')),
    numberBorn: get('NUMBERBORN'),
    numberWeaned: get('NUMBERWEANED'),
    numberButchered: get('NUMBERBUTCHERED'),
    numberKept: get('NUMBERKEPT'),
    notes: get('COMMENTS'),
  }
}

function readWool(node: Element): Wool {
  const get = fields(node)
  return {
    id: get('WID'),
    rabbitId: get('CID'),
    date: date(get('SHEARDATE')),
    prime: get('PRIME'),
    grade2: get('GRADE2'),
    combings: get('COMBINGS'),
    bodyWeight: get('BODYWT'),
    notes: get('COMMENTS'),
  }
}

export function importXml(text: string): Herd {
  const root = parse(text)
  const section = child(root, 'Animals')
  if (!section || (section.children.length && !child(section, 'Record'))) {
    throw new Error('Expected a Rabbit Register Animals section.')
  }
  return validate({
    rabbits: records(root, 'Animals').map(readAnimal),
    litters: records(root, 'Litters').map(readLitter),
    wool: records(root, 'Wool').map(readWool),
    originalXml: text,
  })
}

// Backups use account UUIDs for links, while the retained XML still uses source CIDs.
function withSourceIds(data: Herd) {
  const ids = new Map(data.rabbits.map((r) => [r.id, r.xmlId || r.id]))
  const herd = remapRabbitIds(data, ids)
  unique(herd.rabbits, 'rabbits')
  return herd
}

export function exportXml(data: Herd): string {
  const herd = withSourceIds(data)
  const root = parse(herd.originalXml || '<ExportedData><Animals/></ExportedData>')
  const animals = sync(root, 'Animals', rabbitsWithBreeders(herd), readAnimal, writeAnimal)
  const litters = sync(root, 'Litters', herd.litters, readLitter, (r) => ({
    ID: r.id,
    SIREIDKEY: r.sireId,
    DAMIDKEY: r.damId,
    DATEBRED: r.bred,
    DATEBORN: r.born,
    DATEWEANED: r.weaned,
    NUMBERBORN: r.numberBorn,
    NUMBERWEANED: r.numberWeaned,
    NUMBERBUTCHERED: r.numberButchered,
    NUMBERKEPT: r.numberKept,
    COMMENTS: r.notes,
  }))
  const wool = sync(root, 'Wool', herd.wool, readWool, (r) => ({
    WID: r.id,
    CID: r.rabbitId,
    SHEARDATE: r.date,
    PRIME: r.prime,
    GRADE2: r.grade2,
    COMBINGS: r.combings,
    BODYWT: r.bodyWeight,
    COMMENTS: r.notes,
  }))
  if (herd.originalXml && !animals && !litters && !wool) return herd.originalXml
  return new XMLSerializer().serializeToString(root)
}

// Reserve both sets before assigning IDs so a collision never takes a later row's key.
function collisions(
  existing: string[],
  incoming: string[],
  existingRefs: string[] = [],
  incomingRefs: string[] = [],
) {
  const existingIds = new Set(existing)
  const taken = new Set([...existing, ...existingRefs])
  const reserved = new Set([...taken, ...incoming, ...incomingRefs])
  const changes = new Map<string, string>()
  let next = 1
  // A missing parent or wool link must not start pointing into the other herd.
  const conflicts = new Set(incoming.filter((id) => taken.has(id)))
  for (const id of incomingRefs) {
    if (existingIds.has(id)) conflicts.add(id)
  }
  for (const id of conflicts) {
    while (reserved.has(String(next))) next++
    changes.set(id, String(next++))
  }
  return changes
}

function rabbitRefs(herd: Herd) {
  return [
    ...herd.rabbits.flatMap((r) => [r.sireId, r.damId]),
    ...herd.litters.flatMap((l) => [l.sireId, l.damId]),
    ...herd.wool.map((w) => w.rabbitId),
  ]
}

function mergeXml(
  current: string | undefined,
  source: string | undefined,
  rabbits: Map<string, string>,
  litters: Map<string, string>,
  wool: Map<string, string>,
) {
  if (!source) return current
  if (!current && !rabbits.size && !litters.size && !wool.size) return source
  const root = parse(source)
  // Rekey the source nodes too so later edits patch the right custom fields.
  function update(section: string, keys: Record<string, Map<string, string>>) {
    for (const node of records(root, section)) {
      const get = fields(node)
      for (const [tag, changes] of Object.entries(keys)) {
        const id = changes.get(get(tag))
        if (id) child(node, tag)!.textContent = id
      }
    }
  }
  update('Animals', { CID: rabbits, SireKey: rabbits, DamKey: rabbits })
  update('Litters', { ID: litters, SIREIDKEY: rabbits, DAMIDKEY: rabbits })
  update('Wool', { WID: wool, CID: rabbits })
  if (!current) return new XMLSerializer().serializeToString(root)
  const combined = parse(current)
  for (const section of Array.from(root.children)) {
    const target = child(combined, section.tagName)
    if (target && !section.hasAttributes() && child(section, 'Record')) {
      while (section.firstChild) target.appendChild(section.firstChild)
    } else combined.append(section)
  }
  return new XMLSerializer().serializeToString(combined)
}

export function appendHerd(current: Herd, imported: Herd): Herd {
  const source = imported.originalXml ? withSourceIds(imported) : imported
  const id = (row: { id: string }) => row.id
  const rabbits = collisions(
    current.rabbits.flatMap((r) => [r.id, r.xmlId || r.id]),
    source.rabbits.map(id),
    rabbitRefs(current),
    rabbitRefs(source),
  )
  const litters = collisions(current.litters.map(id), source.litters.map(id))
  const wool = collisions(current.wool.map(id), source.wool.map(id))
  const added = remapRabbitIds(source, rabbits)

  const breeders = [...current.breeders]
  const byDetails = new Map(breeders.map((b) => [breederKey(b.name, b.address), b.id]))
  const breederIds = collisions(breeders.map(id), source.breeders.map(id))
  for (const breeder of source.breeders) {
    const key = breederKey(breeder.name, breeder.address)
    const match = byDetails.get(key)
    if (match) breederIds.set(breeder.id, match)
    else {
      const newId = breederIds.get(breeder.id) ?? breeder.id
      breeders.push({ ...breeder, id: newId })
      byDetails.set(key, newId)
    }
  }

  return {
    ...current,
    breeders,
    rabbits: current.rabbits.concat(
      added.rabbits.map((r) => ({
        ...r,
        xmlId: source.originalXml ? r.id : undefined,
        breederId: r.breederId && (breederIds.get(r.breederId) ?? r.breederId),
      })),
    ),
    litters: current.litters.concat(
      added.litters.map((l) => ({ ...l, id: litters.get(l.id) ?? l.id })),
    ),
    wool: current.wool.concat(added.wool.map((w) => ({ ...w, id: wool.get(w.id) ?? w.id }))),
    originalXml: mergeXml(current.originalXml, source.originalXml, rabbits, litters, wool),
  }
}

// Prefix spreadsheet formulas when producing files for end users.
const formula = /^'*\s*[=+@-]/
function safeCell(value: string) {
  return formula.test(value) ? "'" + value : value
}

export function exportCsv(herd: Herd) {
  const header = [
    'Id',
    'Name',
    'Fatherid',
    'Motherid',
    'Colour',
    'Breed',
    'Sex',
    'Dob',
    'Notes',
    'Father',
    'Mother',
    'Registration',
    'Breeder',
    'address',
    'Call Name',
    'Owner',
    'GW/AW',
    'Points W',
    'Points B',
    'Points D',
    'Points E',
    'Points T',
    'Points F',
    'Points C',
    'Total',
    'Group',
    'Weight',
    'Register number',
    'Date Deceased',
    'Date Sold',
    'RabbitTree unnamed',
    'RabbitTree sire text only',
    'RabbitTree dam text only',
    ...judgingKeys.map((key) => 'Judging ' + judgingFields[key]),
  ]
  const rows = rabbitsWithBreeders(herd).map((r) =>
    csvLine(
      [
        r.id,
        r.name || label(r),
        r.sireId,
        r.damId,
        r.color,
        r.breed,
        r.sex,
        r.dob,
        r.notes,
        r.sireName,
        r.damName,
        r.tattoo,
        r.breeder,
        r.address,
        r.callName,
        r.owner,
        r.gwAw,
        ...POINT_KEYS.map((key) => r.points[key]),
        r.area,
        r.weight,
        r.registration,
        r.died,
        r.sold,
        r.name ? '' : 'yes',
        r.sireTextOnly ? 'yes' : '',
        r.damTextOnly ? 'yes' : '',
        ...judgingKeys.map((key) => r.judging?.[key] ?? ''),
      ].map(safeCell),
    ),
  )
  return [csvLine(header), ...rows].join('\r\n')
}

export function importCsv(text: string): Herd {
  const [header, ...rows] = parseCsv(text)
  const fields =
    header?.map((key) =>
      key
        .trim()
        .toLowerCase()
        .replace(/^rabbitry /, 'rabbittree '),
    ) ?? []
  const nameIndex = fields.indexOf('name')
  if (nameIndex < 0) throw new Error('Choose a Kintraks CSV with a Name column.')
  // Our own CSV uses a marker column to preserve unnamed rows. Reverse
  // spreadsheet quoting only in this format, never for a third-party file.
  if (fields.includes('rabbittree unnamed')) {
    for (const row of rows) {
      row.forEach((value, i) => {
        if (value.startsWith("'") && formula.test(value)) row[i] = value.slice(1)
      })
    }
  }
  // The pedigree parser filters unnamed rows. Use a temporary label so
  // rabbits identified only by tattoo or ID still survive the import.
  const names = rows.map((row) => row[nameIndex]?.trim())
  rows.forEach((row, i) => {
    if (!names[i] || names[i] === '...') row[nameIndex] = 'Unnamed'
  })
  const animals = parseKinTrackCsv([header, ...rows].map(csvLine).join('\n'))
  if (animals.length !== rows.length) throw new Error('Some CSV rows could not be read.')
  const rabbits = animals.map((r, i) => {
    const get = (key: string) => rows[i]![fields.indexOf(key)]?.trim() ?? ''
    return {
      ...newAnimal(r.id),
      ...r,
      name: !names[i] || names[i] === '...' || get('rabbittree unnamed') === 'yes' ? '' : r.name,
      sireTextOnly: get('rabbittree sire text only') === 'yes' || undefined,
      damTextOnly: get('rabbittree dam text only') === 'yes' || undefined,
      area: get('group') || 'Active_I:Active',
      notes: get('notes'),
      registration: get('register number'),
      weight: get('weight'),
      died: date(get('date deceased')),
      sold: date(get('date sold')),
      ...readJudging((key) => get('judging ' + judgingFields[key].toLowerCase())),
    }
  })
  return validate({ rabbits, litters: [], wool: [] })
}
