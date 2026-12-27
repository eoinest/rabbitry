import { createFileRoute, Link, useHydrated, useNavigate } from '@tanstack/react-router'
import { FolderOpen } from 'lucide-react'
import { useRef, useState } from 'react'
import { appendHerd, importCsv, importXml } from '@rabbitry/core/exchange'
import { isHerd, linkBreeders, type Herd } from '@rabbitry/core/model'
import { review } from '@rabbitry/core/review'
import { downloadHerd } from '../download'
import { useRegister } from '../Register'
import { Frame } from '../Screen'

export const Route = createFileRoute('/import')({
  component: ImportPage,
})

function backup(text: string): Herd {
  const { schema, data } = JSON.parse(text)
  if (schema !== 'rabbitry-1' || !isHerd(data)) throw new Error('Invalid RabbitTree backup.')
  if (data.originalXml) importXml(data.originalXml)
  return linkBreeders(data)
}

function count(n: number, label: string) {
  return n + ' ' + label + (n === 1 ? '' : 's')
}

function ImportPage() {
  const { herd, empty, busy, commit } = useRegister()
  const hydrated = useHydrated()
  const navigate = useNavigate()
  const file = useRef<HTMLInputElement>(null)
  const [reading, setReading] = useState(false)
  const [selection, setSelection] = useState<{ name: string; data: Herd } | null>(null)
  const preview = selection?.data
  const [error, setError] = useState('')

  async function pick(f: File) {
    setReading(true)
    setSelection(null)
    setError('')
    try {
      if (f.size > 12_000_000) throw new Error('Choose a file under 12 MB.')
      const text = await f.text()
      const data = /\.xml$/i.test(f.name)
        ? importXml(text)
        : /\.json$/i.test(f.name)
          ? backup(text)
          : importCsv(text)
      setSelection({ name: f.name, data })
    } catch (e) {
      setError(String(e))
    } finally {
      setReading(false)
    }
  }

  async function save(data: Herd) {
    setError('')
    try {
      await commit(appendHerd(herd, data))
      await navigate({ to: '/rabbits', replace: true })
    } catch (e) {
      setError(String(e))
    }
  }

  return (
    <Frame>
      <div className="mx-auto max-w-xl">
        <h1 className="mb-4 text-2xl font-semibold tracking-tight sm:mb-7">Import database</h1>
        <input
          ref={file}
          type="file"
          hidden
          accept=".xml,.csv,.json"
          disabled={!hydrated || busy || reading}
          onChange={(e) => {
            const f = e.target.files?.[0]
            if (f) void pick(f)
            e.target.value = ''
          }}
        />
        <div className="-mx-3">
          <button
            className="action justify-between py-4"
            aria-labelledby="choose-file"
            aria-describedby="file-formats"
            disabled={!hydrated || busy || reading}
            onClick={() => file.current?.click()}
          >
            <span>
              <span id="choose-file" className="font-medium">
                {preview ? 'Choose another file' : 'Choose file'}
              </span>
              <span id="file-formats" className="mt-1 block text-neutral-500">
                Rabbit Register XML, Kintraks CSV or RabbitTree JSON
              </span>
            </span>
            <FolderOpen size={18} className="shrink-0" />
          </button>
        </div>
        {preview && (
          <section
            className="mt-4 space-y-3 border-t border-neutral-100 pt-4 text-sm"
            aria-live="polite"
          >
            <h2 className="text-lg font-semibold tracking-tight">Review import</h2>
            <div>
              <p className="font-medium wrap-anywhere">{selection.name}</p>
              <p>
                {count(preview.rabbits.length, 'rabbit')} ·{' '}
                {count(preview.litters.length, 'litter')} ·{' '}
                {count(preview.wool.length, 'wool record')}
                {preview.breeders.length > 0 && ' · ' + count(preview.breeders.length, 'breeder')}
              </p>
            </div>
            <p className="text-neutral-600">
              {count(review(preview).length, 'item')} flagged for review in this file.{' '}
              {preview.originalXml &&
                'The XML saved to your account may include contacts and private notes.'}
            </p>
            {!empty && (
              <p>
                Your existing records stay in place. Importing the same file again adds copies.{' '}
                <button className="link" disabled={busy} onClick={() => downloadHerd(herd, 'json')}>
                  Back up first
                </button>
              </p>
            )}
          </section>
        )}
        {error && (
          <p role="alert" className="mt-4 wrap-anywhere text-sm text-red-700">
            {error}
          </p>
        )}
        <div className="mt-6 flex justify-end gap-2">
          <Link disabled={busy} className="soft" to="/" replace>
            Cancel
          </Link>
          {preview && (
            <button disabled={busy} className="btn" onClick={() => void save(preview)}>
              {empty ? 'Import' : 'Add to herd'}
            </button>
          )}
        </div>
      </div>
    </Frame>
  )
}
