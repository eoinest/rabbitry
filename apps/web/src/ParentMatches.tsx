import { useState } from 'react'
import { X } from 'lucide-react'
import { label, type Animal } from '@rabbitry/core/model'
import type { parentMatches } from '@rabbitry/core/parentMatches'
import { rabbitDescriptions } from './ParentPicker'

function openDialog(dialog: HTMLDialogElement | null) {
  dialog?.showModal()
}

export function ParentMatches({
  parent,
  matches,
  onCancel,
  onConfirm,
}: {
  parent: Animal
  matches: ReturnType<typeof parentMatches>
  onCancel: () => void
  onConfirm: (childIds: string[]) => void
}) {
  const [selected, setSelected] = useState(() => new Set(matches.map(({ child }) => child.id)))
  const descriptions = rabbitDescriptions(matches.map(({ child }) => child))
  return (
    <dialog
      ref={openDialog}
      onCancel={onCancel}
      aria-labelledby="match-title"
      aria-describedby="match-description"
    >
      <div className="flex items-start justify-between gap-3">
        <h2 id="match-title" className="text-lg font-semibold tracking-tight wrap-anywhere">
          Link {label(parent)}
        </h2>
        <button
          type="button"
          aria-label="Back to rabbit"
          className="soft -mr-3 -mt-2"
          onClick={onCancel}
        >
          <X size={18} />
        </button>
      </div>
      <p id="match-description" className="mt-2 text-sm text-neutral-600">
        Choose which {parent.sex === 'male' ? 'sire' : 'dam'} entries to link.
      </p>
      <div className="mt-4 divide-y divide-neutral-100 border-y border-neutral-100">
        {matches.map(({ child }) => (
          <label
            key={child.id}
            className="flex cursor-pointer items-center gap-3 py-3 text-sm wrap-anywhere"
          >
            <input
              type="checkbox"
              className="size-5 shrink-0 accent-neutral-900"
              checked={selected.has(child.id)}
              onChange={(e) => {
                const next = new Set(selected)
                if (e.target.checked) next.add(child.id)
                else next.delete(child.id)
                setSelected(next)
              }}
            />
            <span className="font-medium">{descriptions.get(child.id)}</span>
          </label>
        ))}
      </div>
      <div className="mt-5 flex flex-wrap-reverse justify-end gap-2">
        <button type="button" className="soft" onClick={() => onConfirm([])}>
          Save without linking
        </button>
        <button
          type="button"
          className="btn"
          disabled={!selected.size}
          onClick={() => onConfirm([...selected])}
        >
          Link {selected.size} {selected.size === 1 ? 'rabbit' : 'rabbits'}
        </button>
      </div>
    </dialog>
  )
}
