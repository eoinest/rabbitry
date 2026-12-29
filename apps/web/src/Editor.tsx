import { parentMatches, type ParentLinks } from '@rabbitry/core/parentMatches'
import { Link, useHydrated, useLocation, useSearch } from '@tanstack/react-router'
import { formatDate, formatGender, POINT_KEYS } from '@pedigree/iagarb'
import { useRegister } from './Register'
import { rabbitTarget } from './paths'
import { weightUnits, displayWeight, toGrams, type WeightUnit } from './weights'
import { pointLabels } from './Judging'
import { useMediaQuery } from './useMediaQuery'
import { ParentMatches } from './ParentMatches'
import { DeleteRabbit } from './DeleteRabbit'
import { BreedPicker } from './BreedPicker'
import { ParentPicker, rabbitDescriptions } from './ParentPicker'
import { useId, useMemo, useState, type FormEvent, type ReactNode } from 'react'
import {
  archived,
  judgingKeys,
  judgingFields,
  newAnimal,
  label,
  type Breeder,
  type Animal,
  type Herd,
  type Kind,
  type Litter,
  type Wool,
} from '@rabbitry/core/model'

type Row = Animal | Litter | Wool | Breeder
type Props = {
  herd: Herd
  kind: Kind
  id: string
  onSave: (next: Herd, parentLinks?: ParentLinks) => void
  onCancel: () => void
  busy: boolean
  saveError: string
  warnings: string[]
}

const control =
  'w-full min-w-0 rounded-md bg-neutral-50 px-3 text-base sm:text-sm outline-none focus:ring-2 focus:ring-neutral-700 placeholder:text-neutral-400'
const input = control + ' h-11 sm:h-10'

function Field({ label, children, wide }: { label: string; children: ReactNode; wide?: boolean }) {
  return (
    <label className={wide ? 'col-span-2 min-w-0' : 'min-w-0'}>
      <span className="mb-1.5 block text-[11px] font-medium tracking-wide text-neutral-600 uppercase">
        {label}
      </span>
      {children}
    </label>
  )
}

function BreederFields({
  breeder,
  onChange,
  inline = false,
}: {
  breeder: Breeder
  onChange: (next: Breeder) => void
  inline?: boolean
}) {
  return (
    <div className="col-span-full grid gap-4">
      <Field label={inline ? 'Breeder name' : 'Name'}>
        <input
          className={input}
          value={breeder.name}
          onChange={(event) => onChange({ ...breeder, name: event.target.value })}
        />
      </Field>
      <Field label={inline ? 'Breeder address' : 'Address'}>
        <textarea
          className={control + ' min-h-20 py-2'}
          rows={3}
          value={breeder.address}
          onChange={(event) => onChange({ ...breeder, address: event.target.value })}
        />
      </Field>
    </div>
  )
}

function BreederRabbits({ id, rabbits }: { id: string; rabbits: Animal[] }) {
  const search = useSearch({ from: '__root__' })
  const { user } = useRegister()
  return (
    <table className="mt-8 w-full table-fixed text-left text-sm text-neutral-600 wrap-anywhere">
      <caption className="pb-2 text-left text-lg font-semibold tracking-tight text-neutral-900">
        Rabbits <span className="ml-1 text-sm font-normal text-neutral-500">{rabbits.length}</span>
      </caption>
      <thead className="caption border-b border-neutral-200">
        <tr className="[&>th]:py-3 [&>th]:font-medium">
          <th scope="col">Name</th>
          <th scope="col" className="w-16 sm:w-24">
            Tattoo
          </th>
          <th scope="col" className="hidden w-20 sm:table-cell">
            Sex
          </th>
          <th scope="col" className="hidden w-1/4 sm:table-cell">
            Breed
          </th>
          <th scope="col" className="w-22 text-right sm:w-26">
            Born
          </th>
        </tr>
      </thead>
      <tbody>
        {rabbits.map((r) => (
          <tr key={r.id} className="border-b border-neutral-100 hover:bg-neutral-50 [&>td]:py-3">
            <th scope="row" className="pr-3 font-medium">
              <Link
                className="flex min-h-11 flex-col justify-center py-2 text-neutral-900 hover:underline max-sm:text-base"
                {...rabbitTarget(user.id, r.id)}
                state={{ fromBreeder: { id, search } }}
              >
                <span>{label(r)}</span>
                <span className="text-xs font-normal text-neutral-500 sm:hidden">
                  {[formatGender(r.sex), r.breed].filter(Boolean).join(' · ')}
                </span>
                {archived(r) && (
                  <span className="text-xs font-normal text-neutral-500">Archived</span>
                )}
              </Link>
            </th>
            <td className="pr-2">{r.tattoo || '—'}</td>
            <td className="hidden sm:table-cell">{formatGender(r.sex) || '—'}</td>
            <td className="hidden pr-2 sm:table-cell">{r.breed || '—'}</td>
            <td className="text-right">{formatDate(r.dob) || '—'}</td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}

function Picker({
  label,
  rabbits,
  value,
  onChange,
  required,
}: {
  label: string
  rabbits: Animal[]
  value: string
  onChange: (id: string) => void
  required?: boolean
}) {
  const list = useId()
  const options = useMemo(
    () => new Map([...rabbitDescriptions(rabbits)].map(([id, text]) => [text, id])),
    [rabbits],
  )
  const choices = useMemo(
    () => [...options].map(([text, id]) => <option key={id} value={text} />),
    [options],
  )
  const [query, setQuery] = useState(() => {
    if (!value) return ''
    return [...options].find(([, id]) => id === value)?.[0] ?? 'Unlinked rabbit'
  })
  return (
    <Field label={label} wide>
      <input
        type="search"
        list={list}
        required={required}
        className={input}
        autoComplete="off"
        placeholder="Search by name or tattoo"
        value={query}
        onFocus={(e) => e.target.select()}
        onChange={(e) => {
          const next = e.target.value
          setQuery(next)
          const id = options.get(next)
          e.target.setCustomValidity(
            next && !id ? 'Choose a rabbit from the list or clear the field.' : '',
          )
          if (id || !next) onChange(id ?? '')
        }}
      />
      <datalist id={list}>{choices}</datalist>
    </Field>
  )
}

function nextId(rows: Row[]) {
  const ids = rows.map((row) => row.id)
  let n = ids.reduce((max, id) => (Number.isSafeInteger(+id) ? Math.max(max, +id) : max), 0) + 1
  if (!Number.isSafeInteger(n)) n = 1
  while (ids.includes(String(n))) n++
  return String(n)
}

export function blank(herd: Herd, kind: Kind): Row {
  if (kind === 'rabbits') return newAnimal('')
  const id = nextId(herd[kind])
  if (kind === 'breeders') return { id, name: '', address: '' }
  if (kind === 'litters')
    return {
      id,
      sireId: '',
      damId: '',
      bred: '',
      born: '',
      weaned: '',
      numberBorn: '',
      numberWeaned: '',
      numberButchered: '',
      numberKept: '',
      notes: '',
    }
  return {
    id,
    rabbitId: '',
    date: '',
    prime: '',
    grade2: '',
    combings: '',
    bodyWeight: '',
    notes: '',
  }
}

// Walk descendants only once, even when the imported pedigree already contains loops.
export function descendants(animals: Animal[], id: string) {
  const children = new Map<string, string[]>()
  for (const r of animals) {
    for (const parent of [r.sireId, r.damId]) {
      if (!parent) continue
      if (!children.has(parent)) children.set(parent, [])
      children.get(parent)!.push(r.id)
    }
  }
  const seen = new Set([id])
  for (const key of seen) for (const child of children.get(key) ?? []) seen.add(child)
  return seen
}

// Non-ISO dates from a CSV remain editable as text. Their day/month order can be ambiguous.
function isoDate(value: string) {
  return /^\d{4}-\d{2}-\d{2}$/.test(value)
}

export function validate(row: Row, before: Row, herd: Herd, creating: boolean) {
  if ('sex' in row && 'sex' in before) {
    if (!row.name.trim() && !row.tattoo.trim() && (creating || before.name || before.tattoo))
      return 'Enter a name or tattoo to identify this rabbit.'
    if (!creating && isoDate(row.dob) && row.dob !== before.dob) {
      const offspring = [...herd.rabbits, ...herd.litters].filter(
        (r) => r.sireId === row.id || r.damId === row.id,
      )
      if (
        offspring.some((r) => {
          const born = 'dob' in r ? r.dob : r.born
          return isoDate(born) && born <= row.dob
        })
      )
        return 'Check the birth date. This rabbit has offspring born on or before that day.'
    }
    if (!creating && row.sex !== before.sex && row.sex) {
      const key = row.sex === 'male' ? 'damId' : 'sireId'
      if ([...herd.rabbits, ...herd.litters].some((child) => child[key] === row.id))
        return 'The selected sex conflicts with a parent link. Check the offspring first.'
    }
  }
  if ('sireId' in row && 'sireId' in before) {
    if (
      row.sireId &&
      row.sireId === row.damId &&
      (row.sireId !== before.sireId || row.damId !== before.damId)
    )
      return 'Choose different rabbits for sire and dam.'
    const dob = 'dob' in row ? row.dob : row.born
    const priorDob = 'dob' in before ? before.dob : before.born
    for (const key of ['sireId', 'damId'] as const) {
      if (!row[key] || (row[key] === before[key] && dob === priorDob)) continue
      const parent = herd.rabbits.find((r) => r.id === row[key])
      if (parent && isoDate(parent.dob) && isoDate(dob) && parent.dob >= dob)
        return 'A parent must be born before its offspring.'
    }
  }
  if ('born' in row && 'born' in before) {
    if (creating && !row.bred && !row.born) return 'Enter a breeding or birth date.'
    if (
      row.born &&
      row.bred &&
      row.bred > row.born &&
      (row.bred !== before.bred || row.born !== before.born)
    )
      return 'Breeding must precede birth.'
    if (
      row.weaned &&
      row.born &&
      row.weaned < row.born &&
      (row.weaned !== before.weaned || row.born !== before.born)
    )
      return 'Weaning cannot precede birth.'
  }
  return ''
}

export function Editor({ herd, kind, id, onSave, onCancel, busy, saveError, warnings }: Props) {
  const hydrated = useHydrated()
  const { imperial } = useRegister()
  const { bodyUnit, woolUnit } = weightUnits(imperial)
  const openJudging = useLocation({ select: (location) => location.hash === 'judging' })
  const mobile = useMediaQuery('(width < 40rem)')
  const [before] = useState<Row>(() => herd[kind].find((r) => r.id === id) ?? blank(herd, kind))
  const [row, setRow] = useState<Row>(before)
  const [error, setError] = useState('')
  const [review, setReview] = useState<{
    data: Herd
    parent: Animal
    matches: ReturnType<typeof parentMatches>
  } | null>(null)
  const [newBreeder, setNewBreeder] = useState<Breeder | null>(null)
  const breeders = useMemo(
    () =>
      [...herd.breeders].sort(
        (a, b) => a.name.localeCompare(b.name, 'en') || a.address.localeCompare(b.address, 'en'),
      ),
    [herd.breeders],
  )
  const linked = useMemo(
    () =>
      kind === 'breeders' && id
        ? herd.rabbits
            .filter((r) => r.breederId === id)
            .sort((a, b) => label(a).localeCompare(label(b), 'en'))
        : [],
    [kind, id, herd.rabbits],
  )
  const [sires, dams] = useMemo(() => {
    const blocked = kind === 'rabbits' ? descendants(herd.rabbits, before.id) : new Set<string>()
    // Allow an existing anomalous link to survive unrelated edits.
    return [
      herd.rabbits.filter(
        (r) =>
          ('sireId' in before && r.id === before.sireId) ||
          (!blocked.has(r.id) && r.sex !== 'female'),
      ),
      herd.rabbits.filter(
        (r) =>
          ('damId' in before && r.id === before.damId) || (!blocked.has(r.id) && r.sex !== 'male'),
      ),
    ] as const
  }, [herd.rabbits, kind, before])

  const patch = (values: Partial<Row>) => {
    setRow({ ...row, ...values } as Row)
    setError('')
  }
  // Leave the draft in grams. An untouched rounded display must never change the stored value.
  const weightField = <T extends Animal | Wool>(
    entry: T,
    key: keyof T & ('weight' | 'prime' | 'grade2' | 'combings' | 'bodyWeight'),
    label: string,
    unit: WeightUnit,
  ) => (
    <Field label={`${label} (${unit})`}>
      <input
        key={unit}
        className={input}
        type="number"
        min={0}
        step="any"
        inputMode="decimal"
        defaultValue={displayWeight(String(entry[key]), unit)}
        onChange={(event) => patch({ [key]: toGrams(event.target.value, unit) })}
      />
    </Field>
  )
  const field = <T extends Row>(
    entry: T,
    key: keyof T & string,
    label: string,
    type = 'text',
    wide = false,
  ) => (
    <Field label={label} wide={wide}>
      <input
        className={input}
        type={type === 'date' && entry[key] && !isoDate(String(entry[key])) ? 'text' : type}
        value={String(entry[key] ?? '')}
        inputMode={type === 'number' ? 'numeric' : undefined}
        min={type === 'number' ? 0 : undefined}
        onChange={(e) => patch({ [key]: e.target.value })}
      />
    </Field>
  )
  const save = (event: FormEvent) => {
    event.preventDefault()
    if (busy || review) return
    const problem = validate(row, before, herd, !id)
    if (problem) return setError(problem)
    let next = row
    let data = herd
    const draft = 'notes' in row ? newBreeder : row
    if (draft) {
      const breeder = { ...draft, name: draft.name.trim(), address: draft.address.trim() }
      if (!breeder.name) return setError('Enter a breeder name.')
      const match = herd.breeders.find(
        (b) => b.id !== breeder.id && b.name === breeder.name && b.address === breeder.address,
      )
      if ('sex' in row) {
        if (!match) data = { ...herd, breeders: [...herd.breeders, breeder] }
        next = { ...row, breederId: (match ?? breeder).id }
      } else {
        if (match) return setError('A breeder with this name and address already exists.')
        next = breeder
      }
    }
    const items = data[kind]
    const updated = {
      ...data,
      [kind]: id ? items.map((r) => (r.id === id ? next : r)) : [...items, next],
    }
    if ('sex' in next) {
      const matches = parentMatches(herd.rabbits, next)
      if (matches.length) {
        setReview({ data: updated, parent: next, matches })
        return
      }
    }
    onSave(updated)
  }
  const title = { rabbits: 'rabbit', litters: 'litter', wool: 'wool record', breeders: 'breeder' }[
    kind
  ]
  const heading = (
    <h1 className="text-center text-base font-semibold tracking-tight sm:text-left sm:text-xl">
      {id ? 'Edit' : 'New'} {title}
    </h1>
  )
  const cancel = (
    <button
      type="button"
      disabled={busy}
      onClick={onCancel}
      className="-ml-3 h-11 rounded-full px-3 text-sm font-medium hover:bg-neutral-100 sm:ml-0 sm:h-10 sm:px-4"
    >
      Cancel
    </button>
  )
  const submit = (
    <button disabled={busy} className="btn px-4 sm:px-6">
      Save
    </button>
  )
  const alert = (error || saveError) && (
    <p className="mt-2 text-sm text-red-700" role="alert">
      {error || saveError}
    </p>
  )
  return (
    <form onSubmit={save}>
      {mobile ? (
        <div className="sticky top-0 z-10 -mx-4 mb-5 border-b border-neutral-100 bg-white px-4 py-2">
          <div className="flex items-center justify-between gap-1">
            {cancel}
            {heading}
            {submit}
          </div>
          {alert}
        </div>
      ) : (
        <div className="mb-7">{heading}</div>
      )}
      {warnings.map((message) => (
        <p key={message} className="mb-2 text-sm text-amber-800">
          {message}
        </p>
      ))}
      <fieldset
        className="record-fields grid w-full min-w-0 grid-cols-2 gap-4 sm:grid-cols-4"
        disabled={busy}
      >
        {!('notes' in row) && <BreederFields breeder={row} onChange={patch} />}
        {'sex' in row && 'sex' in before && (
          <>
            {field(row, 'name', 'Name', 'text', true)}
            {field(row, 'tattoo', 'Tattoo')}
            <Field label="Sex">
              <select
                className={input}
                value={row.sex}
                onChange={(e) => patch({ sex: e.target.value as Animal['sex'] })}
              >
                <option value="">Unknown</option>
                <option value="male">Buck</option>
                <option value="female">Doe</option>
              </select>
            </Field>
            <BreedPicker value={row.breed} onChange={(breed) => patch({ breed })} />
            {field(row, 'color', 'Color')}
            {field(row, 'dob', 'Date of birth', 'date')}
            <ParentPicker
              role="Sire"
              id={row.sireId}
              name={row.sireName}
              rabbits={sires}
              onChange={(sireId, sireName) =>
                patch({ sireId, sireName, sireTextOnly: sireName ? true : undefined })
              }
            />
            <ParentPicker
              role="Dam"
              id={row.damId}
              name={row.damName}
              rabbits={dams}
              onChange={(damId, damName) =>
                patch({ damId, damName, damTextOnly: damName ? true : undefined })
              }
            />
            <Field label="Breeder" wide>
              <select
                className={input}
                value={newBreeder ? 'add' : row.breederId ? 'id:' + row.breederId : ''}
                onChange={(event) => {
                  const value = event.target.value
                  const breeder = breeders.find((b) => 'id:' + b.id === value)
                  setNewBreeder(
                    value === 'add'
                      ? {
                          id: nextId(breeders),
                          name: '',
                          address: row.breederId ? '' : row.address,
                        }
                      : null,
                  )
                  patch({ breederId: breeder?.id, address: '' })
                }}
              >
                <option value="">None</option>
                {breeders.map((b) => (
                  <option key={b.id} value={'id:' + b.id}>
                    {[b.name, b.address].filter(Boolean).join(' · ')}
                  </option>
                ))}
                <option value="add">Add breeder…</option>
              </select>
            </Field>
            {weightField(row, 'weight', 'Weight', bodyUnit)}
            {field(row, 'registration', 'Registration')}
            {newBreeder && (
              <BreederFields
                inline
                breeder={newBreeder}
                onChange={(next) => {
                  setNewBreeder(next)
                  setError('')
                }}
              />
            )}
            {!newBreeder &&
              !row.breederId &&
              before.address &&
              !before.breederId &&
              field(row, 'address', 'Breeder address', 'text', true)}
            <details className="col-span-full">
              <summary className="cursor-pointer text-sm max-sm:py-3 text-neutral-600 hover:text-black">
                More details
              </summary>
              <div className="mt-4 grid grid-cols-2 gap-4 sm:grid-cols-4">
                {field(row, 'callName', 'Call name', 'text', true)}
                {field(row, 'owner', 'Owner', 'text', true)}
                {field(row, 'sold', 'Date sold', 'date')}
                {field(row, 'died', 'Date of death', 'date')}
              </div>
            </details>
            <details
              id="judging"
              open={hydrated && openJudging}
              className="col-span-full scroll-mt-20"
            >
              <summary className="cursor-pointer text-sm max-sm:py-3 text-neutral-600 hover:text-black">
                Judging
              </summary>
              <div className="mt-4 grid grid-cols-2 gap-4 sm:grid-cols-4">
                {judgingKeys.map((key) => {
                  const value = row.judging?.[key] ?? ''
                  const date = key === 'evaluationDate' || key === 'shearingDate'
                  const change = (text: string) =>
                    patch({ judging: { ...row.judging, [key]: text } })
                  return (
                    <Field
                      key={key}
                      label={judgingFields[key]}
                      wide={key === 'comments' || key === 'shearingDate'}
                    >
                      {key === 'comments' ? (
                        <textarea
                          className={control + ' min-h-20 py-2'}
                          rows={3}
                          value={value}
                          onChange={(e) => change(e.target.value)}
                        />
                      ) : (
                        <input
                          className={input}
                          type={date && (!value || isoDate(value)) ? 'date' : 'text'}
                          value={value}
                          onChange={(e) => change(e.target.value)}
                        />
                      )}
                    </Field>
                  )
                })}
                <fieldset className="col-span-full grid grid-cols-2 gap-3 sm:grid-cols-4">
                  <legend className="mb-3 text-sm font-medium">IAGARB points</legend>
                  {POINT_KEYS.map((key) => (
                    <Field key={key} label={pointLabels[key]}>
                      <input
                        className={input}
                        inputMode="decimal"
                        value={row.points[key]}
                        onChange={(e) =>
                          patch({ points: { ...row.points, [key]: e.target.value } })
                        }
                      />
                    </Field>
                  ))}
                  {field(row, 'gwAw', 'GW/AW', 'text', true)}
                </fieldset>
              </div>
            </details>
            {archived(before) && (
              <label className="col-span-full flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  className="size-4 accent-neutral-900"
                  checked={!archived(row)}
                  onChange={(event) =>
                    patch({ area: event.target.checked ? 'Active_I:Active' : before.area })
                  }
                />
                Restore to active rabbits
              </label>
            )}
          </>
        )}
        {'born' in row && (
          <>
            <Picker
              label="Sire"
              value={row.sireId}
              rabbits={sires}
              onChange={(sireId) => patch({ sireId })}
            />
            <Picker
              label="Dam"
              value={row.damId}
              rabbits={dams}
              onChange={(damId) => patch({ damId })}
            />
            {field(row, 'bred', 'Date bred', 'date', true)}
            {field(row, 'born', 'Date born', 'date', true)}
            {field(row, 'numberBorn', 'Born', 'number')}
            {field(row, 'numberWeaned', 'Weaned', 'number')}
            {field(row, 'weaned', 'Date weaned', 'date', true)}
            {field(row, 'numberButchered', 'Butchered', 'number')}
            {field(row, 'numberKept', 'Kept', 'number')}
          </>
        )}
        {'rabbitId' in row && (
          <>
            <Picker
              label="Rabbit"
              value={row.rabbitId}
              rabbits={herd.rabbits}
              required={!id}
              onChange={(rabbitId) => patch({ rabbitId })}
            />
            {field(row, 'date', 'Shearing date', 'date', true)}
            {weightField(row, 'prime', 'Prime', woolUnit)}
            {weightField(row, 'grade2', 'Grade 2', woolUnit)}
            {weightField(row, 'combings', 'Thirds', woolUnit)}
            {weightField(row, 'bodyWeight', 'Body weight', bodyUnit)}
          </>
        )}
        {'notes' in row && (
          <div className="col-span-full">
            <Field label="Notes">
              <textarea
                className={control + ' min-h-20 py-2'}
                rows={3}
                value={row.notes}
                onChange={(e) => patch({ notes: e.target.value })}
              />
            </Field>
          </div>
        )}
      </fieldset>
      {!mobile && alert}
      <div className="mt-6 flex justify-end gap-3">
        {id && 'sex' in before && (
          <DeleteRabbit
            herd={herd}
            rabbit={before}
            busy={busy}
            onSave={onSave}
            onError={setError}
          />
        )}
        {id && !('notes' in before) && !linked.length && (
          <button
            type="button"
            disabled={busy}
            className="mr-auto max-sm:min-h-11 text-sm font-medium text-red-700 hover:underline"
            onClick={() => {
              if (window.confirm('Delete ' + before.name + '?'))
                onSave({ ...herd, breeders: herd.breeders.filter((b) => b.id !== id) })
            }}
          >
            Delete breeder
          </button>
        )}
        {!mobile && cancel}
        {!mobile && submit}
      </div>
      {review && (
        <ParentMatches
          parent={review.parent}
          matches={review.matches}
          onCancel={() => setReview(null)}
          onConfirm={(childIds) => {
            if (busy) return
            setReview(null)
            onSave(
              review.data,
              childIds.length ? { parentId: review.parent.id, childIds } : undefined,
            )
          }}
        />
      )}
      {linked.length > 0 && <BreederRabbits id={id} rabbits={linked} />}
    </form>
  )
}
