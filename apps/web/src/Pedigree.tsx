import { ANCESTOR_SLOTS, buildPedigree, emptyAncestor, type Pedigree } from '@pedigree/iagarb'
import type { Herd } from '@rabbitry/core/model'
import { ArrowLeft, Download, Undo2 } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Sheet } from './components/Sheet'
import { downloadPedigreePdf } from './lib/pdf'

type Props = { herd: Herd; id: string; onBack: () => void }

export function prepare(herd: Herd, id: string) {
  const normalize = (name: string) => name.trim().toLowerCase()
  const unique = new Map<string, string | null>()
  for (const rabbit of herd.rabbits) {
    const key = normalize(rabbit.name)
    if (key) unique.set(key, unique.has(key) ? null : rabbit.id)
  }

  // Resolve names only for name-only imports with a single possible match.
  // Blank the lookup hints so the renderer cannot silently guess another ID.
  const rabbits = herd.rabbits.map((r) => ({
    ...r,
    sireId: r.sireId || unique.get(normalize(r.sireName)) || '',
    damId: r.damId || unique.get(normalize(r.damName)) || '',
    sireName: '',
    damName: '',
  }))
  const byId = new Map(rabbits.map((r) => [r.id, r]))
  const subject = byId.get(id)
  if (!subject) return null

  // Compare IDs within each branch so shared ancestors across branches are retained.
  const source = new Map(herd.rabbits.map((r) => [r.id, r]))
  const base = buildPedigree(rabbits, id)
  let cycle = false
  ANCESTOR_SLOTS.forEach(({ key }, index) => {
    let current = subject
    const path = new Set([id])
    for (const [level, side] of [...key].entries()) {
      const parent = byId.get(side === 'S' ? current.sireId : current.damId)
      if (!parent) {
        // Keep an unlinked name as text without attaching another rabbit's data.
        if (level + 1 === key.length) {
          const original = source.get(current.id)!
          base.ancestors[index]!.name = side === 'S' ? original.sireName : original.damName
        }
        break
      }
      if (path.has(parent.id)) {
        cycle = true
        base.ancestors[index] = emptyAncestor()
        break
      }
      path.add(parent.id)
      current = parent
    }
  })

  // The sheet can fill two more generations when a user picks a parent.
  // Only offer unambiguous names that cannot reintroduce a cycle.
  function safeChoice(candidate: string, path: string[]): boolean {
    if (path.includes(candidate)) return false
    const r = byId.get(candidate)
    if (!r || path.length === 3) return true
    const branch = [...path, candidate]
    return safeChoice(r.sireId, branch) && safeChoice(r.damId, branch)
  }
  const choices = rabbits.filter(
    (r) => unique.get(normalize(r.name)) === r.id && safeChoice(r.id, [id]),
  )
  return { base, choices, cycle }
}

export function PedigreeView({ herd, id, onBack }: Props) {
  const prepared = useMemo(() => prepare(herd, id), [herd, id])
  const [draft, setDraft] = useState<Pedigree | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const value = draft ?? prepared?.base

  const download = async () => {
    if (!value || busy) return
    setBusy(true)
    setError('')
    try {
      await downloadPedigreePdf(value)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not create this PDF.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <header className="sticky top-0 z-20 border-b border-neutral-100 bg-white/95">
        <div className="mx-auto flex h-16 max-w-6xl items-center gap-3 px-4 md:px-6">
          <button
            type="button"
            onClick={onBack}
            className="flex items-center gap-1.5 rounded-full py-2 pr-2 text-sm text-neutral-600 hover:text-black"
          >
            <ArrowLeft size={16} /> Back
          </button>
          <h1 className="hidden text-base font-semibold tracking-tight sm:block">
            IAGARB pedigree
          </h1>
          <div className="ml-auto flex items-center gap-2">
            {draft && (
              <button
                type="button"
                title="Revert edits"
                aria-label="Revert edits"
                onClick={() => {
                  setDraft(null)
                  setError('')
                }}
                className="grid size-9 place-items-center rounded-full text-neutral-500 hover:bg-neutral-100 hover:text-black"
              >
                <Undo2 size={16} />
              </button>
            )}
            <button
              type="button"
              disabled={busy || !value}
              onClick={download}
              className="flex h-10 items-center gap-2 rounded-full bg-neutral-900 pr-5 pl-4 text-sm font-medium text-white hover:bg-neutral-700 disabled:opacity-50"
            >
              <Download size={16} />
              {busy ? 'Preparing…' : 'Download PDF'}
            </button>
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-6xl px-4 py-8 md:px-6 md:py-10">
        {prepared && value ? (
          <>
            <div className="mb-8 space-y-1 px-2 text-sm text-neutral-500">
              <p>Edits apply only to this PDF and disappear when you leave.</p>
              {prepared.cycle && (
                <p className="text-amber-800">
                  A parent link loops back to an earlier rabbit. Check the blank entries before
                  printing.
                </p>
              )}
              {error && (
                <p role="alert" className="text-red-700">
                  {error}
                </p>
              )}
            </div>
            <Sheet
              value={value}
              base={prepared.base}
              rabbits={prepared.choices}
              onChange={setDraft}
            />
          </>
        ) : (
          <p role="alert">Rabbit not found.</p>
        )}
      </main>
    </>
  )
}
