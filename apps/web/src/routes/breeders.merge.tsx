import { createFileRoute, Link, useHydrated } from '@tanstack/react-router'
import { ArrowLeft, ArrowLeftRight, Check, ChevronRight } from 'lucide-react'
import { useMemo, useState } from 'react'
import type { Breeder } from '@rabbitry/core/model'
import { mergeBreeders, similarBreeders, type Pair } from '../breederMerge'
import { useRegister } from '../Register'
import { Frame } from '../Screen'

export const Route = createFileRoute('/breeders/merge')({
  component: MergePage,
})

function rabbitCount(n: number) {
  return n + (n === 1 ? ' rabbit' : ' rabbits')
}

function MergePage() {
  const { herd, busy } = useRegister()
  const hydrated = useHydrated()
  const [pair, setPair] = useState<Pair>()
  const [manual, setManual] = useState(false)
  const [message, setMessage] = useState('')
  const breeders = useMemo(
    () => [...herd.breeders].sort((a, b) => a.name.localeCompare(b.name, 'en')),
    [herd.breeders],
  )
  const { limit = 60 } = Route.useSearch()
  const matches = useMemo(() => similarBreeders(breeders, limit + 1), [breeders, limit])
  const more = matches.length > limit
  const counts = useMemo(() => {
    const byId = new Map<string, number>()
    for (const { breederId } of herd.rabbits) {
      if (breederId) byId.set(breederId, (byId.get(breederId) ?? 0) + 1)
    }
    return byId
  }, [herd.rabbits])
  const count = (b: Breeder) => counts.get(b.id) ?? 0
  const disabled = !hydrated || busy

  return (
    <Frame kind="breeders">
      <div className="mx-auto max-w-2xl">
        <Link className="soft -ml-3 mb-2" to="/breeders" search>
          <ArrowLeft size={16} /> Breeders
        </Link>
        <h1 className="text-2xl font-semibold tracking-tight">Merge breeders</h1>
        {message && (
          <div role="status" className="mt-4 flex items-start gap-2 text-sm wrap-anywhere">
            <Check size={17} className="shrink-0 text-green-700" />
            {message}
          </div>
        )}
        {breeders.length < 2 ? (
          <p className="mt-6 text-sm text-neutral-500">You need at least two breeders to merge.</p>
        ) : (
          <>
            <div className="mt-5 flex flex-wrap items-center justify-between gap-x-2 border-b border-neutral-200">
              <h2 className="text-sm font-medium">
                {manual ? 'Choose two breeders' : 'Similar names'}
                {!manual && (
                  <span className="ml-2 font-normal text-neutral-500">
                    {more ? limit + '+' : matches.length}
                  </span>
                )}
              </h2>
              <button className="soft -mr-3" disabled={disabled} onClick={() => setManual(!manual)}>
                {manual ? 'Show suggestions' : 'Choose manually'}
              </button>
            </div>
            {manual ? (
              <ManualPair breeders={breeders} review={setPair} disabled={disabled} />
            ) : matches.length ? (
              matches.slice(0, limit).map(([a, b]) => (
                <button
                  key={JSON.stringify([a.id, b.id])}
                  disabled={disabled}
                  onClick={() => setPair([a, b])}
                  className="flex w-full items-center gap-3 border-b border-neutral-100 py-4 text-left hover:bg-neutral-50 sm:px-2"
                >
                  <span className="flex min-w-0 flex-1 flex-col gap-1 sm:flex-row sm:items-center sm:gap-5">
                    <span className="flex-1 font-medium wrap-anywhere sm:text-sm">{a.name}</span>
                    <ArrowLeftRight size={16} className="hidden text-neutral-400 sm:block" />
                    <span className="flex-1 font-medium wrap-anywhere sm:text-sm">{b.name}</span>
                  </span>
                  <span className="text-sm text-neutral-500">
                    {rabbitCount(count(a) + count(b))}
                  </span>
                  <ChevronRight size={16} className="shrink-0 text-neutral-400" />
                </button>
              ))
            ) : (
              <p className="py-12 text-center text-sm text-neutral-500">No similar names found.</p>
            )}
            {!manual && more && (
              <Link
                className="soft mt-4"
                to="/breeders/merge"
                search={(prev) => ({ ...prev, limit: limit + 60 })}
                resetScroll={false}
              >
                Show more
              </Link>
            )}
          </>
        )}
        {pair && (
          <ReviewPair
            pair={pair}
            count={count}
            close={() => setPair(undefined)}
            onMerged={(kept) => {
              setMessage(
                'Merged into ' + kept.name + ' · ' + rabbitCount(count(pair[0]) + count(pair[1])),
              )
              setManual(false)
              setPair(undefined)
            }}
          />
        )}
      </div>
    </Frame>
  )
}

function ManualPair({
  breeders,
  review,
  disabled,
}: {
  breeders: Breeder[]
  review: (pair: Pair) => void
  disabled: boolean
}) {
  const [first, setFirst] = useState('')
  const [second, setSecond] = useState('')
  const a = breeders.find((b) => b.id === first)
  const b = breeders.find((b) => b.id === second)
  return (
    <div className="mt-5 grid min-w-0 gap-3">
      {['First breeder', 'Second breeder'].map((label, i) => (
        <select
          key={label}
          aria-label={label}
          className="h-11 w-full min-w-0 rounded-lg bg-neutral-100 px-3 text-sm"
          disabled={disabled}
          value={i ? second : first}
          onChange={(event) => (i ? setSecond : setFirst)(event.target.value)}
        >
          <option value="">{label}</option>
          {breeders.map((b) => (
            <option key={b.id} value={b.id} disabled={b.id === (i ? first : second)}>
              {[b.name, b.address].filter(Boolean).join(' · ')}
            </option>
          ))}
        </select>
      ))}
      <button
        className="btn justify-self-end"
        disabled={disabled || !a || !b || a === b}
        onClick={() => a && b && review([a, b])}
      >
        Review merge
      </button>
    </div>
  )
}

function openDialog(dialog: HTMLDialogElement | null) {
  dialog?.showModal()
}

function ReviewPair({
  pair,
  count,
  close,
  onMerged,
}: {
  pair: Pair
  count: (b: Breeder) => number
  close: () => void
  onMerged: (kept: Breeder) => void
}) {
  const { herd, busy, commit } = useRegister()
  const [keep, setKeep] = useState<Breeder>()
  const [error, setError] = useState('')
  const other = keep === pair[0] ? pair[1] : pair[0]
  async function merge() {
    if (!keep || busy) return
    setError('')
    try {
      await commit(mergeBreeders(herd, keep.id, other.id))
      onMerged(keep)
    } catch (e) {
      setError(String(e))
    }
  }
  return (
    <dialog
      ref={openDialog}
      aria-labelledby="merge-title"
      onCancel={(event) => busy && event.preventDefault()}
      onClose={close}
    >
      <h2 id="merge-title" className="text-lg font-semibold tracking-tight">
        Which breeder should stay?
      </h2>
      <fieldset className="my-4 space-y-2" disabled={busy}>
        {pair.map((b) => (
          <label
            key={b.id}
            className="flex cursor-pointer items-center gap-3 rounded-xl border border-neutral-200 p-3 has-checked:border-neutral-900 has-checked:bg-neutral-50"
          >
            <input
              type="radio"
              name="keep"
              className="size-5 shrink-0 accent-neutral-900"
              checked={b === keep}
              onChange={() => setKeep(b)}
            />
            <span className="min-w-0 text-sm wrap-anywhere">
              <span className="block font-medium">{b.name}</span>
              <span className="block whitespace-pre-line text-neutral-600">
                {b.address || 'No address'}
              </span>
              <span className="mt-1 block text-neutral-500">{rabbitCount(count(b))}</span>
            </span>
          </label>
        ))}
      </fieldset>
      <p className="text-sm text-neutral-600">
        {keep && !keep.address.trim() && other.address.trim()
          ? 'The other breeder and their saved address will be removed. Linked rabbits will have no breeder address.'
          : 'All linked rabbits will use the selected name and address. The other breeder will be removed.'}
      </p>
      {error && (
        <p role="alert" className="mt-3 text-sm text-red-700">
          {error}
        </p>
      )}
      <div className="mt-6 flex justify-end gap-2">
        <button className="soft" disabled={busy} onClick={close}>
          Cancel
        </button>
        <button className="btn" disabled={!keep || busy} onClick={merge}>
          Merge breeders
        </button>
      </div>
    </dialog>
  )
}
