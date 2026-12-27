import { useRef, useState } from 'react'
import { useNavigate } from '@tanstack/react-router'
import { FolderOpen } from 'lucide-react'
import { importXml, importCsv } from '@rabbitry/core/exchange'
import { isHerd, type Herd } from '@rabbitry/core/model'
import { review } from '@rabbitry/core/review'
import { useRegister } from './Register'
import { downloadHerd } from './download'

function backup(text: string): Herd {
  const { schema, data } = JSON.parse(text)
  if (schema !== 'rabbitry-1' || !isHerd(data)) throw new Error('Invalid Rabbitry backup.')
  if (data.originalXml) importXml(data.originalXml)
  return data
}

function openDialog(dialog: HTMLDialogElement | null) {
  dialog?.showModal()
}

export function ImportDialog({ onClose }: { onClose: () => void }) {
  const { herd, empty, busy, commit } = useRegister()
  const navigate = useNavigate()
  const file = useRef<HTMLInputElement>(null)
  const [preview, setPreview] = useState<Herd | null>(null)
  const [error, setError] = useState('')
  const pick = async (f: File) => {
    try {
      if (f.size > 12_000_000) throw new Error('Choose a file under 12 MB.')
      const text = await f.text()
      const data = /\.xml$/i.test(f.name)
        ? importXml(text)
        : /\.json$/i.test(f.name)
          ? backup(text)
          : importCsv(text)
      setPreview(data)
      setError('')
    } catch (e) {
      setError(String(e))
    }
  }
  const save = async (data: Herd) => {
    try {
      await commit(data)
      await navigate({ to: '/rabbits', replace: true })
      onClose()
    } catch (e) {
      setError(String(e))
    }
  }
  return (
    <dialog ref={openDialog} aria-label="Import records" onClose={onClose}>
      <h2 className="mb-4 text-xl font-semibold tracking-tight">
        {preview ? 'Review import' : 'Import records'}
      </h2>
      {!preview ? (
        <>
          <input
            ref={file}
            type="file"
            hidden
            accept=".xml,.csv,.json"
            onChange={(e) => {
              const f = e.target.files?.[0]
              if (f) void pick(f)
              e.target.value = ''
            }}
          />
          <button className="action" onClick={() => file.current?.click()}>
            <FolderOpen size={16} />
            Choose file
          </button>
          <p className="px-3 text-xs text-neutral-500">
            Rabbit Register XML, Kintraks CSV or Rabbitry JSON
          </p>
        </>
      ) : (
        <>
          <p className="text-sm">
            {preview.rabbits.length} rabbits · {preview.litters.length} litters ·{' '}
            {preview.wool.length} wool records
          </p>
          <p className="my-3 text-sm text-neutral-600">
            {review(preview).length} items flagged for review. The full file will be saved to your
            account.{' '}
            {preview.originalXml ? 'The original XML may include contacts and private notes.' : ''}
          </p>
          {!empty && (
            <p className="text-sm">
              This replaces the current herd.{' '}
              <button className="link" onClick={() => downloadHerd(herd, 'json')}>
                Back up first
              </button>
            </p>
          )}
        </>
      )}
      {error && (
        <p role="alert" className="my-4 text-sm text-red-700">
          {error}
        </p>
      )}
      <div className="mt-6 flex justify-end gap-2">
        <button disabled={busy} className="soft" onClick={onClose}>
          Cancel
        </button>
        {preview && (
          <button disabled={busy} className="btn" onClick={() => void save(preview)}>
            {empty ? 'Import' : 'Replace herd'}
          </button>
        )}
      </div>
    </dialog>
  )
}
