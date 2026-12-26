import {
  ANCESTOR_SLOTS,
  POINT_KEYS,
  createLookup,
  setAncestor,
  type Pedigree,
  type Rabbit,
} from '@pedigree/iagarb'
import { ChevronDown } from 'lucide-react'
import { useMediaQuery } from '../useMediaQuery'
import type { InputHTMLAttributes, ReactNode } from 'react'

type Change = (fn: (draft: Pedigree) => void) => void

function Cell({
  value,
  base,
  onValue,
  className = '',
  ...rest
}: {
  value: string
  base: string | undefined
  onValue: (v: string) => void
} & Omit<InputHTMLAttributes<HTMLInputElement>, 'value' | 'onChange'>) {
  return (
    <input
      placeholder="—"
      {...rest}
      value={value}
      data-edited={value !== (base ?? '') || undefined}
      onChange={(e) => onValue(e.target.value)}
      spellCheck={false}
      className={`h-8 w-full min-w-0 rounded-md bg-transparent px-2 text-sm transition outline-none placeholder:text-neutral-200 hover:bg-neutral-50 focus:bg-neutral-100 data-edited:text-blue-600 ${className}`}
    />
  )
}

function Field({
  label,
  children,
  className = '',
}: {
  label: string
  children: ReactNode
  className?: string
}) {
  return (
    <label className={`block min-w-0 ${className}`}>
      <span className="block px-2 max-lg:mb-1 text-[11px] font-medium tracking-wide text-neutral-400 uppercase">
        {label}
      </span>
      {children}
    </label>
  )
}

function Fold({
  label,
  summary,
  children,
  expanded,
}: {
  label: string
  summary: ReactNode
  children: ReactNode
  expanded?: boolean
}) {
  return (
    <details
      aria-label={label}
      className="border-b border-neutral-100 open:[&>summary>svg]:rotate-180"
      open={expanded}
    >
      <summary className="flex min-h-14 list-none items-center gap-3 py-2">
        {summary}
        <ChevronDown size={16} className="shrink-0 text-neutral-400" />
      </summary>
      <div className="pb-4">{children}</div>
    </details>
  )
}

function Section({
  title,
  children,
  compact,
  hint,
  expanded,
}: {
  title: string
  children: ReactNode
  compact?: boolean
  hint?: string
  expanded?: boolean
}) {
  if (compact)
    return (
      <Fold
        label={title}
        expanded={expanded}
        summary={
          <>
            <h2 className="mr-auto shrink-0 font-medium">{title}</h2>
            <span className="truncate text-sm text-neutral-500">{hint}</span>
          </>
        }
      >
        {children}
      </Fold>
    )
  return (
    <section>
      <h2 className="mb-3 px-2 text-xs font-semibold tracking-widest text-neutral-900 uppercase">
        {title}
      </h2>
      {children}
    </section>
  )
}

const POINT_LABEL: Record<(typeof POINT_KEYS)[number], string> = {
  w: 'W',
  b: 'B',
  d: 'D',
  e: 'E',
  t: 'T',
  f: 'F',
  c: 'C',
  total: 'Σ',
}

const RESULT_LABEL: Record<(typeof POINT_KEYS)[number], string> = {
  w: 'Weight',
  b: 'Body Type',
  d: 'Wool Density',
  e: 'Evenness of Wool',
  t: 'Wool Texture',
  f: 'Furnishings',
  c: 'Condition',
  total: 'Total',
}

const GENERATIONS = [
  { title: 'Parents', from: 0, to: 2 },
  { title: 'Grandparents', from: 2, to: 6 },
  { title: 'Great-grandparents', from: 6, to: 14 },
]

export function Sheet({
  value,
  base,
  rabbits,
  onChange,
}: {
  value: Pedigree
  base: Pedigree
  rabbits: Rabbit[]
  onChange: (next: Pedigree) => void
}) {
  const compact = useMediaQuery('(width < 64rem)')

  const change: Change = (fn) => {
    const next = structuredClone(value)
    fn(next)
    onChange(next)
  }
  const lookup = createLookup(rabbits)
  const r = value.rabbit
  const rb = base.rabbit
  const j = value.judging
  const w = value.wool

  const setAncestorName = (i: number, name: string) => {
    const match = lookup.find('', name)
    if (match && match.name === name) return onChange(setAncestor(value, rabbits, i, match.id))
    change((d) => void (d.ancestors[i]!.name = name))
  }

  // The table and the phone layout edit the same cells, including herd autofill.
  function ancestorRow(i: number) {
    const a = value.ancestors[i]!
    const b = base.ancestors[i]!
    const slot = ANCESTOR_SLOTS[i]!
    const fields = (
      [
        ['name', 'Name'],
        ['tattoo', 'Tattoo #'],
        ['breeder', 'Breeder'],
        ['gwAw', 'GW/AW'],
      ] as const
    ).map(([key, label]) => {
      const cell = (
        <Cell
          list={key === 'name' ? 'herd' : undefined}
          value={a[key]}
          base={b[key]}
          onValue={(v) =>
            key === 'name' ? setAncestorName(i, v) : change((d) => void (d.ancestors[i]![key] = v))
          }
          className={key === 'tattoo' ? 'font-mono text-xs' : ''}
        />
      )
      if (!compact) return <td key={key}>{cell}</td>
      return (
        <Field
          key={key}
          label={label}
          className={key === 'name' || key === 'breeder' ? 'col-span-2' : ''}
        >
          {cell}
        </Field>
      )
    })
    const points = POINT_KEYS.map((pk) => {
      const cell = (
        <Cell
          inputMode="decimal"
          value={a.points[pk]}
          base={b.points[pk]}
          onValue={(v) => change((d) => void (d.ancestors[i]!.points[pk] = v))}
          className={`px-0 text-center ${pk === 'total' ? 'font-semibold' : ''}`}
        />
      )
      if (!compact) return <td key={pk}>{cell}</td>
      return (
        <Field key={pk} label={RESULT_LABEL[pk]}>
          {cell}
        </Field>
      )
    })
    if (!compact)
      return (
        <tr key={slot.key}>
          <td className="pr-2 text-xs whitespace-nowrap">
            <span className={slot.key.startsWith('S') ? 'text-neutral-900' : 'text-neutral-400'}>
              {slot.label}
            </span>
          </td>
          {fields}
          {points}
        </tr>
      )

    const relation = [...slot.key]
      .map((side, level) => {
        const name = side === 'S' ? 'Sire' : 'Dam'
        return level === 0 ? name : name.toLowerCase()
      })
      .join('’s ')
    return (
      <Fold
        label={relation}
        key={slot.key}
        summary={
          <>
            <span className="mr-auto shrink-0 text-sm text-neutral-500">{relation}</span>
            <span className="truncate text-sm font-medium">{a.name || a.tattoo || '—'}</span>
          </>
        }
      >
        <div className="grid grid-cols-3 gap-3">{fields}</div>
        <details className="mt-1">
          <summary className="py-3 text-sm text-neutral-600">IAGARB points</summary>
          <div className="grid grid-cols-2 items-end gap-3 sm:grid-cols-4">{points}</div>
        </details>
      </Fold>
    )
  }

  return (
    <div className="pedigree-sheet lg:space-y-14">
      <datalist id="herd">
        {rabbits.map((x) => (
          <option key={x.id} value={x.name} />
        ))}
      </datalist>

      <Section compact={compact} title="Rabbit" hint={r.name || r.tattoo}>
        <div className="grid grid-cols-2 gap-x-2 gap-y-4 md:grid-cols-12">
          <Field label="Name" className="col-span-2 md:col-span-4">
            <Cell
              value={r.name}
              base={rb.name}
              onValue={(v) => change((d) => void (d.rabbit.name = v))}
              className="font-semibold"
            />
          </Field>
          <Field label="Color" className="md:col-span-2">
            <Cell
              value={r.color}
              base={rb.color}
              onValue={(v) => change((d) => void (d.rabbit.color = v))}
            />
          </Field>
          <Field label="Tattoo #" className="md:col-span-2">
            <Cell
              value={r.tattoo}
              base={rb.tattoo}
              onValue={(v) => change((d) => void (d.rabbit.tattoo = v))}
              className="font-mono"
            />
          </Field>
          <Field label="Gender" className="md:col-span-2">
            <div className="flex h-11 gap-1 lg:h-8">
              {['Buck', 'Doe'].map((g) => (
                <button
                  key={g}
                  type="button"
                  onClick={() =>
                    change((d) => void (d.rabbit.gender = d.rabbit.gender === g ? '' : g))
                  }
                  aria-pressed={r.gender === g}
                  data-on={r.gender === g || undefined}
                  className="flex-1 rounded-md text-sm text-neutral-400 transition hover:bg-neutral-50 data-on:bg-neutral-900 data-on:text-white"
                >
                  {g}
                </button>
              ))}
            </div>
          </Field>
          <Field label="Date of birth" className="md:col-span-2">
            <Cell
              value={r.dob}
              base={rb.dob}
              onValue={(v) => change((d) => void (d.rabbit.dob = v))}
              placeholder="MM/DD/YYYY"
            />
          </Field>
          <Field label="Breeder" className="col-span-2 md:col-span-3">
            <Cell
              value={r.breeder}
              base={rb.breeder}
              onValue={(v) => change((d) => void (d.rabbit.breeder = v))}
            />
          </Field>
          <Field label="Address" className="col-span-2 md:col-span-4">
            <Cell
              value={r.address}
              base={rb.address}
              onValue={(v) => change((d) => void (d.rabbit.address = v))}
            />
          </Field>
          <Field label="Signature" className="md:col-span-2">
            <Cell
              value={r.signature}
              base={rb.signature}
              onValue={(v) => change((d) => void (d.rabbit.signature = v))}
              className="italic"
            />
          </Field>
          <Field label="Secretary" className="md:col-span-3">
            <Cell
              value={value.secretary}
              base={base.secretary}
              onValue={(v) => change((d) => void (d.secretary = v))}
            />
          </Field>
        </div>
      </Section>

      {compact ? (
        GENERATIONS.map(({ title, from, to }) => {
          const entries = value.ancestors.slice(from, to)
          const known = entries.filter((a) => a.name || a.tattoo).length
          return (
            <Section
              key={title}
              compact
              title={title}
              hint={`${known} of ${entries.length}`}
              expanded={from === 0}
            >
              <div className="pl-3 [&>details:last-child]:border-0">
                {entries.map((_, index) => ancestorRow(from + index))}
              </div>
            </Section>
          )
        })
      ) : (
        <Section title="Pedigree">
          <div className="-mx-2 overflow-x-auto px-2">
            <table className="w-full min-w-[56rem] border-separate border-spacing-0 text-sm">
              <thead>
                <tr className="text-[11px] font-medium tracking-wide text-neutral-400 uppercase">
                  <th className="w-24" />
                  <th className="px-2 pb-2 text-left font-medium">Name</th>
                  <th className="w-32 px-2 pb-2 text-left font-medium">Tattoo #</th>
                  <th className="w-36 px-2 pb-2 text-left font-medium">Breeder</th>
                  <th className="w-24 px-2 pb-2 text-left font-medium">GW/AW</th>
                  {POINT_KEYS.map((k) => (
                    <th key={k} className="w-11 pb-2 text-center font-medium">
                      {POINT_LABEL[k]}
                    </th>
                  ))}
                </tr>
              </thead>
              {GENERATIONS.map((g) => (
                <tbody
                  key={g.title}
                  className="[&>tr:first-child>td]:border-t [&>tr:first-child>td]:border-neutral-200 [&>tr:first-child>td]:pt-2 [&>tr:last-child>td]:pb-2"
                >
                  {value.ancestors.slice(g.from, g.to).map((_, k) => ancestorRow(g.from + k))}
                </tbody>
              ))}
            </table>
          </div>
        </Section>
      )}

      <div className="lg:grid lg:grid-cols-3 lg:gap-8">
        <Section compact={compact} title="Judging">
          <div className="space-y-3">
            {(
              [
                ['evaluationDate', 'Evaluation date'],
                ['ageAtJudging', 'Age at judging'],
                ['shearingDate', 'Certified shearing date'],
                ['judge', 'Judge'],
                ['location', 'Location'],
              ] as const
            ).map(([k, label]) => (
              <Field key={k} label={label}>
                <Cell
                  value={j[k]}
                  base={base.judging[k]}
                  onValue={(v) => change((d) => void (d.judging[k] = v))}
                />
              </Field>
            ))}
            <Field label="Comments">
              <textarea
                value={j.comments}
                rows={3}
                data-edited={j.comments !== base.judging.comments || undefined}
                onChange={(e) => change((d) => void (d.judging.comments = e.target.value))}
                placeholder="—"
                className="w-full resize-none rounded-md placeholder:text-neutral-200 bg-transparent px-2 py-1.5 text-sm outline-none hover:bg-neutral-50 focus:bg-neutral-100 data-edited:text-blue-600"
              />
            </Field>
          </div>
        </Section>

        <Section compact={compact} title="Results">
          <div className="divide-y divide-neutral-100">
            {POINT_KEYS.map((k) => (
              <label key={k} className="flex items-center gap-3 py-0.5">
                <span className="w-5 text-center text-xs font-semibold text-neutral-400">
                  {k === 'total' ? 'Σ' : k.toUpperCase()}
                </span>
                <span
                  className={`flex-1 text-sm ${k === 'total' ? 'font-semibold' : 'text-neutral-600'}`}
                >
                  {RESULT_LABEL[k]}
                </span>
                <span className="w-20">
                  <Cell
                    inputMode="decimal"
                    value={value.results[k]}
                    base={base.results[k]}
                    onValue={(v) => change((d) => void (d.results[k] = v))}
                    className={`text-right ${k === 'total' ? 'font-semibold' : ''}`}
                  />
                </span>
              </label>
            ))}
          </div>
        </Section>

        <Section compact={compact} title="Wool">
          <div className="space-y-3">
            <div className="grid grid-cols-2 items-end gap-2">
              <Field label="Crimp">
                <Cell
                  value={w.crimp}
                  base={base.wool.crimp}
                  onValue={(v) => change((d) => void (d.wool.crimp = v))}
                />
              </Field>
              <Field label="Crimp distribution">
                <Cell
                  value={w.crimpDistribution}
                  base={base.wool.crimpDistribution}
                  onValue={(v) => change((d) => void (d.wool.crimpDistribution = v))}
                />
              </Field>
            </div>
            <Field label="Color saturation">
              <Cell
                value={w.colorSaturation}
                base={base.wool.colorSaturation}
                onValue={(v) => change((d) => void (d.wool.colorSaturation = v))}
              />
            </Field>
            <table className="w-full text-sm">
              <thead>
                <tr className="text-[11px] font-medium tracking-wide text-neutral-400 uppercase">
                  <th className="w-10" />
                  {['1st', '2nd', '3rd', 'Σ'].map((h) => (
                    <th key={h} className="pb-1 text-center font-medium">
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {(['gw', 'aw'] as const).map((row) => (
                  <tr key={row}>
                    <td
                      className="text-xs font-semibold text-neutral-400 uppercase"
                      title={row === 'gw' ? 'Gross weight' : 'Adjusted weight'}
                    >
                      {row}
                    </td>
                    {w[row].map((v, i) => (
                      <td key={i}>
                        <Cell
                          inputMode="decimal"
                          aria-label={row.toUpperCase() + ' ' + (i === 3 ? 'total' : i + 1)}
                          value={v}
                          base={base.wool[row][i]}
                          onValue={(nv) => change((d) => void (d.wool[row][i] = nv))}
                          className={`px-0 text-center ${i === 3 ? 'font-semibold' : ''}`}
                        />
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
            <div className="grid grid-cols-2 items-end gap-2">
              <Field label="After shearing">
                <div className="relative">
                  <Cell
                    inputMode="decimal"
                    value={w.weightAfterShearing}
                    base={base.wool.weightAfterShearing}
                    onValue={(v) => change((d) => void (d.wool.weightAfterShearing = v))}
                    className="pr-8"
                  />
                  <span className="pointer-events-none absolute top-1/2 -translate-y-1/2 right-2 text-sm text-neutral-300">
                    lbs
                  </span>
                </div>
              </Field>
              <Field label="GW/AW">
                <Cell
                  value={w.performance}
                  base={base.wool.performance}
                  onValue={(v) => change((d) => void (d.wool.performance = v))}
                />
              </Field>
            </div>
          </div>
        </Section>
      </div>
    </div>
  )
}
