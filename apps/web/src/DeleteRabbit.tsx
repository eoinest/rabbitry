import { useRef } from 'react'
import { exportXml } from '@rabbitry/core/exchange'
import { label, type Animal, type Herd, type Litter } from '@rabbitry/core/model'

export function removeRabbit(herd: Herd, id: string): Herd {
  if (!id || !herd.rabbits.some((r) => r.id === id)) throw new Error('Rabbit no longer exists.')
  function unlink<T extends Animal | Litter>(row: T): T {
    if (row.sireId !== id && row.damId !== id) return row
    const next = { ...row }
    if (next.sireId === id) {
      next.sireId = ''
      if ('sireName' in next) next.sireName = ''
    }
    if (next.damId === id) {
      next.damId = ''
      if ('damName' in next) next.damName = ''
    }
    return next
  }
  const next: Herd = {
    ...herd,
    rabbits: herd.rabbits.filter((r) => r.id !== id).map(unlink),
    litters: herd.litters.map(unlink),
    wool: herd.wool.map((w) => (w.rabbitId === id ? { ...w, rabbitId: '' } : w)),
  }
  // A printed cage label may outlive the record. Reserve its number for future additions.
  if (Number.isSafeInteger(+id) && +id > (herd.highestDeletedRabbitId ?? 0))
    next.highestDeletedRabbitId = +id
  // Rebuild the retained source too, so a JSON backup cannot resurrect the removed record.
  if (herd.originalXml) next.originalXml = exportXml(next)
  return next
}

export function DeleteRabbit({
  herd,
  rabbit,
  onSave,
  busy,
  onError,
}: {
  herd: Herd
  rabbit: Animal
  busy: boolean
  onSave: (next: Herd) => void
  onError: (error: string) => void
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  const { id } = rabbit
  const parent = (r: Animal | Litter) => r.damId === id || r.sireId === id
  const kids = herd.rabbits.filter((r) => r.id !== id && parent(r)).length
  const litters = herd.litters.filter(parent).length
  const wool = herd.wool.filter((r) => r.rabbitId === id).length
  function confirm() {
    dialog.current?.close()
    try {
      onSave(removeRabbit(herd, id))
    } catch {
      onError('Could not update the source records. The rabbit was kept.')
    }
  }
  return (
    <>
      <button
        type="button"
        className="mr-auto max-sm:min-h-11 text-sm font-medium text-red-700 hover:underline"
        disabled={busy}
        onClick={() => dialog.current?.showModal()}
      >
        Delete rabbit
      </button>
      <dialog ref={dialog} aria-labelledby="remove-title">
        <h2 id="remove-title" className="text-lg font-semibold tracking-tight">
          Delete {label(rabbit)}?
        </h2>
        <p className="mt-3 text-sm text-neutral-600">
          This permanently deletes rabbit #{id}
          {rabbit.tattoo && rabbit.tattoo !== label(rabbit) ? ' · ' + rabbit.tattoo : ''} from this
          herd.
        </p>
        {kids + litters + wool > 0 && (
          <p className="mt-2 text-sm text-neutral-600">
            Linked records will stay, with this rabbit removed from them.
          </p>
        )}
        <ul className="mt-2 text-sm">
          {kids > 0 && <li>{kids} offspring</li>}
          {litters > 0 && (
            <li>
              {litters} {litters === 1 ? 'litter' : 'litters'}
            </li>
          )}
          {wool > 0 && (
            <li>
              {wool} wool {wool === 1 ? 'record' : 'records'}
            </li>
          )}
        </ul>
        <div className="mt-6 flex justify-end gap-2">
          <button type="button" className="soft" onClick={() => dialog.current?.close()}>
            Cancel
          </button>
          <button
            type="button"
            disabled={busy}
            className="btn bg-red-700! hover:bg-red-800!"
            onClick={confirm}
          >
            Delete rabbit
          </button>
        </div>
      </dialog>
    </>
  )
}
