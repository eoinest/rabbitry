import { Images } from './Images'
import { Link, useHydrated, useLocation } from '@tanstack/react-router'
import { breederTarget, createPaths, rabbitTarget, recordTarget } from './paths'
import { useRegister } from './Register'
import { weightUnits, displayWeight } from './weights'
import { RabbitExport } from './RabbitExport'
import { Judging } from './Judging'
import { useMemo } from 'react'
import { archived, label, labelWithTattoo, type Herd, type Kind } from '@rabbitry/core/model'
import { formatDate, formatGender } from '@pedigree/iagarb'
import { ChevronRight, ArrowLeft, Plus, Search, Merge } from 'lucide-react'
import type { Issue } from '@rabbitry/core/review'
export const sections = {
  rabbits: 'Rabbits',
  litters: 'Litters',
  wool: 'Wool',
  breeders: 'Breeders',
}
const addLabels = {
  rabbits: 'Add rabbit',
  litters: 'Add litter',
  wool: 'Add shearing',
  breeders: 'Add breeder',
}
export const initialList = { query: '', filter: 'All', limit: 60 }
type Props = {
  herd: Herd
  kind: Kind
  issues: Issue[]
  list: typeof initialList
  setList: (next: typeof initialList) => void
}

export function Records({ herd, kind, issues, list, setList }: Props) {
  const { user, imperial } = useRegister()
  const { bodyUnit, woolUnit } = weightUnits(imperial)
  const { query, limit } = list
  const rows = useMemo(() => {
    if (kind === 'breeders') {
      return herd.breeders
        .map(({ id, name, address }) => ({
          id,
          title: name,
          subtitle: address,
          detail: '',
          cells: [name, address],
          search: [name, address].join(' ').toLowerCase(),
          flagged: false,
          archive: false,
        }))
        .sort((a, b) => a.title.localeCompare(b.title, 'en'))
    }
    const breeders = new Map(herd.breeders.map((b) => [b.id, b.name]))
    const names = new Map(herd.rabbits.map((r) => [r.id, label(r)]))
    const name = (id: string) => names.get(id) || (id ? 'Unlinked rabbit' : '')
    const flagged = new Set(issues.filter((i) => i.kind === kind).map((i) => i.id))
    return herd[kind]
      .map((r) => {
        const date = 'sex' in r ? r.dob : 'born' in r ? r.born || r.bred : r.date
        const cells =
          'sex' in r
            ? [label(r), r.tattoo, formatGender(r.sex), r.breed, formatDate(date)]
            : 'born' in r
              ? [
                  name(r.damId),
                  name(r.sireId),
                  r.numberBorn,
                  r.numberWeaned,
                  r.numberButchered ?? '',
                  r.numberKept ?? '',
                ]
              : [
                  name(r.rabbitId),
                  displayWeight(r.prime, woolUnit),
                  displayWeight(r.grade2, woolUnit),
                  displayWeight(r.combings, woolUnit),
                  formatDate(date),
                  displayWeight(r.bodyWeight, bodyUnit),
                ]
        const search = [
          ...cells,
          date,
          r.notes,
          ...('sex' in r
            ? [r.callName, r.color, r.breederId && breeders.get(r.breederId), r.registration]
            : ['#' + r.id]),
        ]
          .join(' ')
          .toLowerCase()
        const subtitle =
          'sex' in r
            ? [cells[2], r.breed]
            : 'born' in r
              ? [
                  r.numberBorn && r.numberBorn + ' born',
                  r.numberWeaned && r.numberWeaned + ' weaned',
                  r.numberButchered && r.numberButchered + ' butchered',
                  r.numberKept && r.numberKept + ' kept',
                ]
              : [
                  cells[1] && `${cells[1]} ${woolUnit} prime`,
                  cells[2] && `${cells[2]} ${woolUnit} grade 2`,
                  cells[3] && `${cells[3]} ${woolUnit} thirds`,
                ]
        return {
          id: r.id,
          title: 'born' in r ? [cells[0], cells[1]].filter(Boolean).join(' × ') : cells[0],
          subtitle: subtitle.filter(Boolean).join(' · '),
          detail: 'sex' in r ? (r.tattoo !== cells[0] ? r.tattoo : '') : formatDate(date),
          date,
          cells,
          search,
          flagged: flagged.has(r.id),
          archive: 'sex' in r && archived(r),
        }
      })
      .sort((a, b) =>
        kind === 'rabbits'
          ? a.cells[0].localeCompare(b.cells[0], 'en')
          : b.date.localeCompare(a.date, 'en'),
      )
  }, [kind, herd, issues, woolUnit, bodyUnit])
  const filters = kind === 'rabbits' ? ['All', 'Active', 'Archived'] : ['All']
  if (list.filter === 'Review' || rows.some((r) => r.flagged)) filters.push('Review')
  const filter = filters.includes(list.filter) ? list.filter : 'All'
  const shown = rows.filter(
    (r) =>
      r.search.includes(query.toLowerCase().trim()) &&
      (filter === 'All' ||
        (filter === 'Review' ? r.flagged : filter === 'Active' ? !r.archive : r.archive)),
  )
  const cols = {
    breeders: ['Name', 'Address'],
    rabbits: ['Name', 'Tattoo', 'Sex', 'Breed', 'Born'],
    litters: ['Dam', 'Sire', 'Born', 'Weaned', 'Butchered', 'Kept'],
    wool: [
      'Rabbit',
      `Prime (${woolUnit})`,
      `Grade 2 (${woolUnit})`,
      `Thirds (${woolUnit})`,
      'Date sheared',
      `Weight (${bodyUnit})`,
    ],
  }[kind]
  const widths = {
    breeders: ['w-1/3', 'min-w-0 flex-1'],
    rabbits: [
      'min-w-0 flex-1',
      'w-26 sm:w-32',
      'hidden w-24 sm:block',
      'hidden w-46 md:block',
      'hidden w-28 lg:block',
    ],
    litters: [
      'min-w-0 flex-1',
      'min-w-0 flex-1',
      'w-12 md:w-20',
      'w-16 md:w-24',
      'w-20 md:w-28',
      'w-12 md:w-20',
    ],
    wool: [
      'min-w-0 flex-1',
      'w-18 md:w-24',
      'w-20 md:w-24',
      'w-18 md:w-24',
      'w-24 md:w-28',
      'w-20 md:w-24',
    ],
  }[kind]
  return (
    <>
      <div className="mb-4 flex items-center justify-between sm:mb-7">
        <h1 className="flex items-baseline gap-2 text-2xl font-semibold tracking-tight">
          {sections[kind]}
          <span className="text-sm font-normal tracking-normal text-neutral-500">
            {shown.length}
          </span>
        </h1>
        <Link className="btn max-sm:px-4" to={createPaths[kind]} search>
          <Plus size={16} />
          {addLabels[kind]}
        </Link>
      </div>
      <div className="mb-3 flex flex-wrap items-center gap-2 sm:mb-6 sm:gap-3">
        <label className="flex h-11 min-w-0 flex-1 basis-full sm:h-10 sm:min-w-48 sm:basis-0 items-center gap-2 rounded-xl bg-neutral-100/80 px-3 focus-within:ring-1 focus-within:ring-neutral-400">
          <Search size={16} className="shrink-0 text-neutral-500" />
          <input
            type="search"
            aria-label="Search records"
            placeholder={kind === 'rabbits' ? 'Name, tattoo, or breed' : 'Search records'}
            className="min-w-0 flex-1 bg-transparent text-sm outline-none!"
            value={query}
            onChange={(e) => {
              setList({ query: e.target.value, filter, limit: initialList.limit })
            }}
          />
        </label>
        {kind === 'breeders' && herd.breeders.length > 1 && (
          <Link className="soft -ml-2 sm:ml-0" to="/breeders/merge" search>
            <Merge size={16} />
            Merge breeders
          </Link>
        )}
        {filters.length > 1 && (
          <div className="flex gap-1 max-sm:w-full">
            {filters.map((f) => (
              <button
                key={f}
                className="min-h-11 min-w-11 rounded-full px-3 py-2 text-sm max-[23rem]:px-2 sm:min-h-0 sm:min-w-0 text-neutral-500 aria-pressed:bg-neutral-100 aria-pressed:font-medium aria-pressed:text-neutral-900"
                aria-pressed={f === filter}
                onClick={() => {
                  setList({ query, filter: f, limit: initialList.limit })
                }}
              >
                {f}
              </button>
            ))}
          </div>
        )}
      </div>
      <div className="caption hidden gap-3 sm:flex border-b border-neutral-200 px-2 py-3">
        {cols.map((c, i) => (
          <span key={c} className={widths[i]}>
            {c}
          </span>
        ))}
        <span className="w-4" />
      </div>
      {shown.slice(0, limit).map((row) => (
        <Link
          key={row.id}
          {...recordTarget(kind, row.id, user.id)}
          search
          className="group flex min-h-15 w-full items-center gap-2 border-b border-neutral-100 py-3 text-left text-sm text-neutral-600 hover:bg-neutral-50 sm:min-h-0 sm:gap-3 sm:px-2 sm:py-4"
        >
          <span className="min-w-0 flex-1 sm:hidden">
            <span className="flex items-center gap-2">
              <span className="truncate text-base font-medium text-neutral-900">
                {row.title || '#' + row.id}
              </span>
              {row.flagged && (
                <span
                  className="size-1.5 shrink-0 rounded-full bg-amber-600"
                  aria-label="Needs review"
                />
              )}
            </span>
            <span
              className={`block text-[13px] text-neutral-500 ${kind === 'litters' || kind === 'wool' ? 'text-pretty wrap-anywhere' : 'truncate'}`}
            >
              {[row.archive && 'Archived', row.subtitle].filter(Boolean).join(' · ')}
            </span>
          </span>
          <span className="max-w-[40%] truncate text-right text-neutral-500 sm:hidden">
            {row.detail}
            {kind === 'wool' && row.cells[5] && (
              <span className="block text-[13px]">
                {row.cells[5]} {bodyUnit}
              </span>
            )}
          </span>
          {row.cells.map((cell, i) => (
            <span
              className={
                widths[i] +
                ' max-sm:hidden truncate ' +
                (i === 0 ? 'font-medium text-neutral-900' : '')
              }
              key={i}
            >
              {cell || '—'}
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
          <ChevronRight
            size={16}
            className="shrink-0 text-neutral-400 group-hover:text-neutral-700"
          />
        </Link>
      ))}
      {!shown.length && (
        <p className="py-14 text-center text-sm text-neutral-500">
          {rows.length ? 'No matches.' : 'No records yet.'}
        </p>
      )}
      {shown.length > limit && (
        <button className="soft mt-4" onClick={() => setList({ ...list, limit: limit + 100 })}>
          Show more ({shown.length - limit})
        </button>
      )}
    </>
  )
}

export function RabbitBackLink({ className }: { className: string }) {
  const { user, herd } = useRegister()
  const hydrated = useHydrated()
  const from = useLocation({ select: (location) => location.state.fromBreeder })
  const breeder = hydrated && from && herd.breeders.find((b) => b.id === from.id)
  if (breeder) {
    return (
      <Link
        className={className + ' min-w-0'}
        {...breederTarget(user.id, breeder.id)}
        search={from.search}
        aria-label={'Back to breeder ' + breeder.name}
      >
        <ArrowLeft size={16} className="shrink-0" />
        <span className="truncate">{breeder.name}</span>
      </Link>
    )
  }
  return (
    <Link className={className} to="/rabbits" search>
      <ArrowLeft size={16} /> Rabbits
    </Link>
  )
}

export function Detail({ herd, id, issues }: { herd: Herd; id: string; issues: Issue[] }) {
  const { user, imperial } = useRegister()
  const { bodyUnit, woolUnit } = weightUnits(imperial)
  const r = herd.rabbits.find((r) => r.id === id)!
  const breeder = herd.breeders.find((b) => b.id === r.breederId)
  const address = breeder?.address ?? r.address
  const kin = herd.rabbits.filter((a) => a.sireId === id || a.damId === id)
  const wool = herd.wool.filter((w) => w.rabbitId === id)
  const litters = herd.litters.filter((l) => l.damId === id || l.sireId === id)
  function relative(key: string, fallback: string) {
    const parent = herd.rabbits.find((a) => a.id === key)
    return parent ? (
      <Link
        className="link max-sm:-my-2.5 max-sm:py-2.5 max-sm:text-left max-sm:text-base"
        {...rabbitTarget(user.id, key)}
        search
      >
        {labelWithTattoo(parent)}
      </Link>
    ) : (
      fallback || '—'
    )
  }
  return (
    <div className="mx-auto max-w-2xl wrap-anywhere">
      <RabbitBackLink className="soft mb-7 -ml-3 max-w-full max-sm:hidden" />
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="max-sm:w-full">
          <h1 className="text-2xl font-semibold tracking-tight">{label(r)}</h1>
          <p className="mt-1 text-sm text-neutral-500">
            {[r.tattoo, formatGender(r.sex), r.breed, archived(r) ? 'Archived' : '']
              .filter(Boolean)
              .join(' · ')}
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-2 max-sm:w-full">
          <Link
            className="btn h-11 min-w-28 max-sm:flex-1"
            {...rabbitTarget(user.id, id, 'edit')}
            state
            search
          >
            Edit
          </Link>
          <RabbitExport key={id} rabbit={r} />
        </div>
      </div>
      {issues
        .filter((i) => i.kind === 'rabbits' && i.id === id)
        .map((i) => (
          <p key={i.message} className="mt-4 text-sm text-amber-800">
            {i.message}
          </p>
        ))}
      <Images key={'photos-' + id} rabbitId={id} />
      <dl className="mt-4 grid grid-cols-2 gap-x-6 gap-y-4 border-y border-neutral-100 py-5 sm:gap-y-6 sm:py-7 text-sm">
        {Object.entries({
          Born: formatDate(r.dob) || '—',
          Color: r.color || '—',
          Sire: relative(r.sireId, r.sireName),
          Dam: relative(r.damId, r.damName),
          Breeder: breeder && (
            <Link className="link max-sm:text-base" {...breederTarget(user.id, breeder.id)}>
              {breeder.name}
            </Link>
          ),
          'Breeder address': address && <span className="whitespace-pre-line">{address}</span>,
          Weight: r.weight && `${displayWeight(r.weight, bodyUnit)} ${bodyUnit}`,
          Registration: r.registration,
          Owner: r.owner,
          Sold: formatDate(r.sold),
          Died: formatDate(r.died),
        }).map(([k, v]) =>
          v ? (
            <div key={k}>
              <dt className="caption mb-1">{k}</dt>
              <dd className="wrap-anywhere max-sm:text-base">{v}</dd>
            </div>
          ) : null,
        )}
      </dl>
      <Judging key={id} rabbit={r} />
      {r.notes && <p className="my-6 text-sm whitespace-pre-wrap">{r.notes}</p>}
      {kin.length > 0 && (
        <section className="mt-6">
          <h2 className="caption">Offspring</h2>
          <div className="mt-2 flex flex-wrap gap-3">
            {kin.map((a) => (
              <Link
                key={a.id}
                className="link max-sm:text-left"
                {...rabbitTarget(user.id, a.id)}
                search
              >
                {label(a)}
              </Link>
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
              {formatDate(w.date) || '#' + w.id} · {displayWeight(w.prime, woolUnit) || '—'}{' '}
              {woolUnit} prime · {displayWeight(w.grade2, woolUnit) || '—'} {woolUnit} grade 2
            </p>
          ))}
        </section>
      )}
    </div>
  )
}
