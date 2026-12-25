import { useRef, useState } from 'react'
import { ArrowUpDown, Upload, Download } from 'lucide-react'
import { importXml, importCsv, exportXml, exportCsv } from '@rabbitry/core/exchange'
import { newAnimal, type Herd } from '@rabbitry/core/model'
import { review } from '@rabbitry/core/review'

function backup(text: string): Herd {
  const { schema, data } = JSON.parse(text)
  const fail = () => {
    throw new Error('Invalid Rabbitry backup.')
  }
  if (schema !== 'rabbitry-1' || !data || typeof (data.originalXml ?? '') !== 'string') fail()
  for (const [key, model] of Object.entries({
    rabbits: newAnimal(''),
    litters: {
      id: '',
      sireId: '',
      damId: '',
      born: '',
      bred: '',
      weaned: '',
      numberBorn: '',
      numberWeaned: '',
      notes: '',
    },
    wool: {
      id: '',
      rabbitId: '',
      date: '',
      prime: '',
      grade2: '',
      combings: '',
      bodyWeight: '',
      notes: '',
    },
  })) {
    const seen = new Set()
    if (!Array.isArray(data[key])) fail()
    for (const row of data[key]) {
      if (!row?.id || seen.has(row.id)) fail()
      seen.add(row.id)
      for (const field of Object.keys(model)) {
        if (field === 'points') {
          for (const k of Object.keys(newAnimal('').points))
            if (typeof row.points?.[k] !== 'string') fail()
        } else if (typeof row[field] !== 'string') fail()
      }
    }
  }
  if (data.originalXml) importXml(data.originalXml)
  return data
}
function download(herd: Herd, kind: 'json' | 'xml' | 'csv') {
  const text =
    kind === 'json'
      ? JSON.stringify({ schema: 'rabbitry-1', data: herd })
      : kind === 'xml'
        ? exportXml(herd)
        : exportCsv(herd)
  const a = document.createElement('a')
  a.download = 'Rabbitry-' + new Date().toISOString().slice(0, 10) + '.' + kind
  a.href = URL.createObjectURL(new Blob([text], { type: 'application/octet-stream' }))
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 10000)
}
export function DataMenu({
  herd,
  cloud,
  onImport,
  busy,
  choose,
}: {
  herd: Herd
  cloud: boolean
  onImport: (h: Herd) => Promise<void>
  busy: boolean
  choose: boolean
}) {
  const file = useRef<HTMLInputElement>(null)
  const dialog = useRef<HTMLDialogElement>(null)
  const [preview, setPreview] = useState<Herd | null>(null)
  const [error, setError] = useState('')
  const open = () => {
    setError('')
    setPreview(null)
    dialog.current?.showModal()
  }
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
  const save = (type: 'json' | 'xml' | 'csv') => {
    try {
      download(herd, type)
      dialog.current?.close()
    } catch (e) {
      setError(String(e))
    }
  }
  return (
    <>
      <button
        className="soft"
        aria-label={choose ? 'Import file' : 'Import or export'}
        onClick={open}
      >
        {choose ? (
          <>
            <Upload size={16} />
            Import file
          </>
        ) : (
          <ArrowUpDown size={17} />
        )}
      </button>
      <dialog ref={dialog} aria-label="Import or export">
        <h2 className="mb-4 text-xl font-semibold tracking-tight">
          {preview ? 'Review import' : choose ? 'Import records' : 'Import or export'}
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
              <Upload size={16} />
              Choose file
            </button>
            <p className="px-3 text-xs text-neutral-500">
              Rabbit Register XML, Kintraks CSV or Rabbitry JSON
            </p>
            {!choose && (
              <div className="mt-4 border-t border-neutral-100 pt-3">
                <button className="action" onClick={() => save('json')}>
                  <Download size={16} />
                  Full backup · JSON
                </button>
                <button className="action" onClick={() => save('xml')}>
                  <Download size={16} />
                  Rabbit Register · XML
                </button>
                <button className="action" onClick={() => save('csv')}>
                  <Download size={16} />
                  Kintraks · Rabbits only · CSV
                </button>
                <p className="px-3 pt-2 text-xs text-neutral-500">
                  XML and backups may contain original contacts and journal entries.
                </p>
              </div>
            )}
          </>
        ) : (
          <>
            <p className="text-sm">
              {preview.rabbits.length} rabbits · {preview.litters.length} litters ·{' '}
              {preview.wool.length} wool records
            </p>
            <p className="my-3 text-sm text-neutral-600">
              {review(preview).length} items flagged for review.{' '}
              {cloud
                ? 'The full file will be saved to your account.'
                : 'Stored only in this browser.'}{' '}
              {preview.originalXml
                ? 'The original XML may include contacts and private notes.'
                : ''}
            </p>
            {!choose && (
              <p className="text-sm">
                This replaces the current herd.{' '}
                <button className="link" onClick={() => download(herd, 'json')}>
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
          <button disabled={busy} className="soft" onClick={() => dialog.current?.close()}>
            Cancel
          </button>
          {preview && (
            <button
              disabled={busy}
              className="btn"
              onClick={() =>
                onImport(preview)
                  .then(() => dialog.current?.close())
                  .catch((e) => setError(String(e)))
              }
            >
              {busy ? 'Saving…' : choose ? 'Import' : 'Replace herd'}
            </button>
          )}
        </div>
      </dialog>
    </>
  )
}
