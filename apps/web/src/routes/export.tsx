import { createFileRoute, Link, useHydrated } from '@tanstack/react-router'
import { Download } from 'lucide-react'
import { useState } from 'react'
import { downloadHerd, type ExportFormat } from '../download'
import { useRegister } from '../Register'
import { Frame } from '../Screen'

export const Route = createFileRoute('/export')({
  component: ExportPage,
})

const formats = [
  {
    kind: 'json',
    name: 'Full backup',
    description: 'All records in a file you can restore in RabbitTree.',
  },
  { kind: 'xml', name: 'Rabbit Register', description: 'Rabbits, litters, and wool records.' },
  { kind: 'csv', name: 'Kintraks', description: 'Rabbits only, including pedigree fields.' },
] as const

function ExportPage() {
  const { herd, empty } = useRegister()
  const hydrated = useHydrated()
  const [error, setError] = useState('')

  function save(kind: ExportFormat) {
    setError('')
    try {
      downloadHerd(herd, kind)
    } catch (e) {
      setError(String(e))
    }
  }

  return (
    <Frame>
      <div className="mx-auto max-w-xl">
        <h1 className="mb-4 text-2xl font-semibold tracking-tight sm:mb-7">Export database</h1>
        {empty ? (
          <p className="text-sm">
            No records to export.{' '}
            <Link className="link" to="/">
              Back to register
            </Link>
          </p>
        ) : (
          <>
            <div className="-mx-3 space-y-1">
              {formats.map(({ kind, name, description }) => (
                <button
                  key={kind}
                  className="action justify-between py-4"
                  disabled={!hydrated}
                  onClick={() => save(kind)}
                >
                  <span>
                    <span className="font-medium">
                      {name} · {kind.toUpperCase()}
                    </span>
                    <span className="mt-1 block text-neutral-500">{description}</span>
                  </span>
                  <Download size={18} className="shrink-0" />
                </button>
              ))}
            </div>
            <p className="mt-4 text-sm text-neutral-600">
              Exports exclude rabbit photos and herd logos.
            </p>
            {herd.originalXml && (
              <p className="mt-4 border-t border-neutral-100 pt-4 text-sm text-neutral-600">
                JSON and XML files may include contacts and journal entries from the original
                import.
              </p>
            )}
            {error && (
              <p role="alert" className="mt-4 text-sm text-red-700">
                {error}
              </p>
            )}
          </>
        )}
      </div>
    </Frame>
  )
}
