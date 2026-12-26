import { useMemo, useState } from 'react'
import { archived, label, type Herd, type Kind } from '@rabbitry/core/model'
import { formatDate, formatGender } from '@pedigree/iagarb'
import { ChevronRight, ArrowLeft, Plus, Search } from 'lucide-react'
import type { Issue } from '@rabbitry/core/review'
export const sections = { rabbits: 'Rabbits', litters: 'Litters', wool: 'Wool' }
const addLabels = { rabbits: 'Add rabbit', litters: 'Add litter', wool: 'Add shearing' }
type Props = { herd: Herd; kind: Kind; open: (id: string) => void; issues: Issue[] }

export function Records({ herd, kind, open, issues }: Props) {
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState('All')
  const [limit, setLimit] = useState(60)
  const rows = useMemo(() => {
    const names = new Map(herd.rabbits.map((r) => [r.id, label(r)]))
    const name = (id: string) => names.get(id) || (id ? 'Unlinked #' + id : '')
    const flagged = new Set(issues.filter((i) => i.kind === kind).map((i) => i.id))
    return herd[kind]
      .map((r) => {
        const cells =
          'sex' in r
            ? [label(r), r.tattoo, formatGender(r.sex), r.breed, r.dob]
            : 'born' in r
              ? [name(r.damId), name(r.sireId), r.numberBorn, r.numberWeaned, r.born || r.bred]
              : [name(r.rabbitId), r.prime, r.grade2, r.combings, r.date]
        const search = [
          ...cells,
          r.notes,
          '#' + r.id,
          ...('sex' in r ? [r.callName, r.color, r.breeder, r.registration] : []),
        ]
          .join(' ')
          .toLowerCase()
        return {
          id: r.id,
          cells,
          search,
          flagged: flagged.has(r.id),
          archive: 'sex' in r && archived(r),
        }
      })
      .sort((a, b) =>
        kind === 'rabbits'
          ? a.cells[0].localeCompare(b.cells[0])
          : b.cells[4].localeCompare(a.cells[4]),
      )
  }, [kind, herd, issues])
  const filters = kind === 'rabbits' ? ['All', 'Active', 'Archived'] : ['All']
  if (rows.some((r) => r.flagged)) filters.push('Review')
  const shown = rows.filter(
    (r) =>
      r.search.includes(query.toLowerCase().trim()) &&
      (filter === 'All' ||
        (filter === 'Review' ? r.flagged : filter === 'Active' ? !r.archive : r.archive)),
  )
  const cols = {
    rabbits: ['Name', 'Tattoo', 'Sex', 'Breed', 'Born'],
    litters: ['Dam', 'Sire', 'Born', 'Weaned', 'Born or bred'],
    wool: ['Rabbit', 'Prime (g)', 'Grade 2 (g)', 'Combings (g)', 'Sheared'],
  }[kind]
  const widths = [
    'min-w-0 flex-1',
    'w-26 sm:w-32',
    'hidden w-24 sm:block',
    'hidden w-46 md:block',
    'hidden w-28 lg:block',
  ]
  return (
    <>
      <div className="mb-7 flex items-center justify-between">
        <h1 className="flex items-center gap-2 text-2xl font-semibold tracking-tight">
          {sections[kind]}
          <span className="text-sm font-normal tracking-normal text-neutral-500">
            {shown.length}
          </span>
        </h1>
        <button className="btn" onClick={() => open('')}>
          <Plus size={16} />
          {addLabels[kind]}
        </button>
      </div>
      <div className="mb-6 flex flex-wrap items-center gap-3">
        <label className="flex h-10 min-w-48 flex-1 items-center gap-2 rounded-xl bg-neutral-100/80 px-3 focus-within:ring-1 focus-within:ring-neutral-400">
          <Search size={16} className="shrink-0 text-neutral-500" />
          <input
            type="search"
            aria-label="Search records"
            placeholder={kind === 'rabbits' ? 'Search by name, tattoo or breed' : 'Search records'}
            className="min-w-0 flex-1 bg-transparent text-sm outline-none!"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value)
              setLimit(60)
            }}
          />
        </label>
        {filters.length > 1 && (
          <div className="flex gap-1">
            {filters.map((f) => (
              <button
                key={f}
                className="rounded-full px-3 py-2 text-sm text-neutral-500 aria-pressed:bg-neutral-100 aria-pressed:font-medium aria-pressed:text-neutral-900"
                aria-pressed={f === filter}
                onClick={() => {
                  setFilter(f)
                  setLimit(60)
                }}
              >
                {f}
              </button>
            ))}
          </div>
        )}
      </div>
      <div className="caption flex gap-3 border-b border-neutral-200 px-2 py-3">
        {cols.map((c, i) => (
          <span key={c} className={widths[i]}>
            {c}
          </span>
        ))}
        <span className="w-4" />
      </div>
      {shown.slice(0, limit).map((row) => (
        <button
          key={row.id}
          onClick={() => open(row.id)}
          className="group flex w-full items-center gap-3 border-b border-neutral-100 px-2 py-4 text-left text-sm text-neutral-600 hover:bg-neutral-50"
        >
          {row.cells.map((cell, i) => (
            <span
              className={widths[i] + ' truncate ' + (i === 0 ? 'font-medium text-neutral-900' : '')}
              key={i}
            >
              {(i === 4 ? formatDate(cell) : cell) || '—'}
              {i === 0 && row.archive && (
                <span className="ml-2 text-xs font-normal text-neutral-500">Archived</span>
              )}
              {i === 0 && row.flagged && (
                <span
                  className="ml-2 inline-block size-1.5 rounded-full bg-amber-600"
                  title="Needs review"
                />
              )}
            </span>
          ))}
          <ChevronRight size={16} className="text-neutral-300 group-hover:text-neutral-700" />
        </button>
      ))}
      {!shown.length && (
        <p className="py-14 text-center text-sm text-neutral-500">
          {rows.length ? 'No matches.' : 'No records yet.'}
        </p>
      )}
      {shown.length > limit && (
        <button className="soft mt-4" onClick={() => setLimit(limit + 100)}>
          Show more ({shown.length - limit})
        </button>
      )}
    </>
  )
}

export function Detail({
  herd,
  id,
  issues,
  go,
  edit,
  pedigree,
  back,
}: {
  herd: Herd
  id: string
  issues: Issue[]
  go: (id: string) => void
  edit: () => void
  pedigree: () => void
  back: () => void
}) {
  const r = herd.rabbits.find((r) => r.id === id)!
  const kin = herd.rabbits.filter((a) => a.sireId === id || a.damId === id)
  const wool = herd.wool.filter((w) => w.rabbitId === id)
  const litters = herd.litters.filter((l) => l.damId === id || l.sireId === id)
  function relative(key: string, fallback: string) {
    const parent = herd.rabbits.find((a) => a.id === key)
    return parent ? (
      <button className="link" onClick={() => go(key)}>
        {label(parent)}
      </button>
    ) : (
      fallback || '—'
    )
  }
  return (
    <div className="mx-auto max-w-2xl">
      <button className="soft mb-7 -ml-3" onClick={back}>
        <ArrowLeft size={16} /> Rabbits
      </button>
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">{label(r)}</h1>
          <p className="mt-1 text-sm text-neutral-500">
            {[r.tattoo, formatGender(r.sex), r.breed, archived(r) ? 'Archived' : '', '#' + id]
              .filter(Boolean)
              .join(' · ')}
          </p>
        </div>
        <div className="flex gap-2">
          <button className="soft" onClick={edit}>
            Edit
          </button>
          <button className="btn" onClick={pedigree}>
            Pedigree
          </button>
        </div>
      </div>
      {issues
        .filter((i) => i.kind === 'rabbits' && i.id === id)
        .map((i) => (
          <p key={i.message} className="mt-4 text-sm text-amber-800">
            {i.message}
          </p>
        ))}
      <dl className="mt-8 grid grid-cols-2 gap-6 border-y border-neutral-100 py-7 text-sm">
        {Object.entries({
          Born: formatDate(r.dob) || '—',
          Color: r.color || '—',
          Sire: relative(r.sireId, r.sireName),
          Dam: relative(r.damId, r.damName),
          Breeder: r.breeder,
          Weight: r.weight && r.weight + ' g',
          Registration: r.registration,
          Owner: r.owner,
          Sold: formatDate(r.sold),
          Died: formatDate(r.died),
          'GW/AW': r.gwAw,
        }).map(([k, v]) =>
          v ? (
            <div key={k}>
              <dt className="caption mb-1">{k}</dt>
              <dd className="wrap-anywhere">{v}</dd>
            </div>
          ) : null,
        )}
      </dl>
      {r.notes && <p className="my-6 text-sm whitespace-pre-wrap">{r.notes}</p>}
      {kin.length > 0 && (
        <section className="mt-6">
          <h2 className="caption">Offspring</h2>
          <div className="mt-2 flex flex-wrap gap-3">
            {kin.map((a) => (
              <button key={a.id} className="link" onClick={() => go(a.id)}>
                {label(a)}
              </button>
            ))}
          </div>
        </section>
      )}
      {litters.length > 0 && (
        <section className="mt-6">
          <h2 className="caption">Litters</h2>
          {litters.map((l) => (
            <p key={l.id} className="mt-2 text-sm">
              {formatDate(l.born || l.bred) || '#' + l.id} · {l.numberBorn || '—'} born ·{' '}
              {l.numberWeaned || '—'} weaned
            </p>
          ))}
        </section>
      )}
      {wool.length > 0 && (
        <section className="mt-6">
          <h2 className="caption">Wool</h2>
          {wool.map((w) => (
            <p key={w.id} className="mt-2 text-sm">
              {formatDate(w.date) || '#' + w.id} · {w.prime || '—'} g prime · {w.grade2 || '—'} g
              grade 2
            </p>
          ))}
        </section>
      )}
    </div>
  )
}
