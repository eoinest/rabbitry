import { useHydrated, useLocation } from '@tanstack/react-router'
import { POINT_KEYS } from '@pedigree/iagarb'
import { useRegister } from './Register'
import { weightUnits, displayWeight, toGrams, type WeightUnit } from './weights'
import { pointLabels } from './Judging'
import { useMediaQuery } from './useMediaQuery'
import { DeleteRabbit } from './DeleteRabbit'
import { BreedPicker } from './BreedPicker'
import { ParentPicker, rabbitDescriptions } from './ParentPicker'
import { useId, useMemo, useState, type FormEvent, type ReactNode } from 'react'
import {
  archived,
  judgingKeys,
  judgingFields,
  newAnimal,
  type Animal,
  type Herd,
  type Kind,
  type Litter,
  type Wool,
} from '@rabbitry/core/model'

type Row = Animal | Litter | Wool
type Props = {
  herd: Herd
  kind: Kind
  id: string
  onSave: (next: Herd) => void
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

export function blank(herd: Herd, kind: Kind): Row {
  if (kind === 'rabbits') return newAnimal('')
  const ids = herd[kind].map((row) => row.id)
  let n = ids.reduce((max, id) => (Number.isSafeInteger(+id) ? Math.max(max, +id) : max), 0) + 1
  if (!Number.isSafeInteger(n)) n = 1
  while (ids.includes(String(n))) n++
  const id = String(n)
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
        value={String(entry[key])}
        inputMode={type === 'number' ? 'numeric' : undefined}
        min={type === 'number' ? 0 : undefined}
        onChange={(e) => patch({ [key]: e.target.value })}
      />
    </Field>
  )
  const save = (event: FormEvent) => {
    event.preventDefault()
    if (busy) return
    const problem = validate(row, before, herd, !id)
    if (problem) return setError(problem)
    const items = herd[kind]
    onSave({ ...herd, [kind]: id ? items.map((r) => (r.id === id ? row : r)) : [...items, row] })
  }
  const title = { rabbits: 'rabbit', litters: 'litter', wool: 'wool record' }[kind]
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
            {field(row, 'breeder', 'Breeder', 'text', true)}
            {weightField(row, 'weight', 'Weight', bodyUnit)}
            {field(row, 'registration', 'Registration')}
            <details className="col-span-full">
              <summary className="cursor-pointer text-sm max-sm:py-3 text-neutral-600 hover:text-black">
                More details
              </summary>
              <div className="mt-4 grid grid-cols-2 gap-4 sm:grid-cols-4">
                {field(row, 'callName', 'Call name', 'text', true)}
                {field(row, 'owner', 'Owner', 'text', true)}
                {field(row, 'address', 'Address', 'text', true)}
                {field(row, 'sold', 'Date sold', 'date')}
                {field(row, 'died', 'Date of death', 'date')}
                {field(row, 'gwAw', 'GW/AW', 'text', true)}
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
            {weightField(row, 'combings', 'Combings', woolUnit)}
            {weightField(row, 'bodyWeight', 'Body weight', bodyUnit)}
          </>
        )}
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
        {!mobile && cancel}
        {!mobile && submit}
      </div>
    </form>
  )
}
