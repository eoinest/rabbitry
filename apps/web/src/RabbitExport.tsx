import { useRef, useState } from 'react'
import { Link, useHydrated, useRouter } from '@tanstack/react-router'
import { ArrowLeft, ChevronRight, Download, FileText, QrCode, Share, X } from 'lucide-react'
import { label, type Animal } from '@rabbitry/core/model'
import { rabbitTarget, recordParams } from './paths'
import { useRegister } from './Register'

async function cageLabel(url: string, name: string) {
  const { encode } = await import('uqr')
  const { data, size } = encode(url, { ecc: 'Q', border: 4 })
  // Use whole pixels for every module, including the white margin around the code.
  const scale = Math.ceil(1000 / size)
  const width = size * scale
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = width + 120
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('Canvas unavailable')
  ctx.fillStyle = 'white'
  ctx.fillRect(0, 0, width, canvas.height)
  ctx.fillStyle = 'black'
  data.forEach((row, y) =>
    row.forEach((dark, x) => {
      if (dark) ctx.fillRect(x * scale, y * scale, scale, scale)
    }),
  )
  ctx.font = 'bold 84px system-ui, sans-serif'
  ctx.textAlign = 'center'
  ctx.fillText(name, width / 2, width + 64, width - 80)
  return canvas.toDataURL('image/png')
}

export function RabbitExport({ rabbit }: { rabbit: Animal }) {
  const { user } = useRegister()
  const router = useRouter()
  const hydrated = useHydrated()
  const dialog = useRef<HTMLDialogElement>(null)
  const [png, setPng] = useState<string | null>(null)
  const [error, setError] = useState('')
  const name = label(rabbit)

  async function showQr() {
    setError('')
    setPng('')
    try {
      const { pathname } = router.buildLocation({ ...rabbitTarget(user.id, rabbit.id), search: {} })
      const labelPng = await cageLabel(new URL(pathname, window.location.origin).href, name)
      // The user may already have returned to the export options while the QR library loaded.
      setPng((current) => (current === null ? null : labelPng))
    } catch {
      setError('Could not create the QR code. Try again or check the length of the rabbit ID.')
    }
  }

  return (
    <>
      <button
        className="grid size-11 shrink-0 place-items-center rounded-full bg-neutral-100 hover:bg-neutral-200"
        aria-label="Export"
        title="Export"
        aria-haspopup="dialog"
        disabled={!hydrated}
        onClick={() => {
          setPng(null)
          setError('')
          dialog.current?.showModal()
        }}
      >
        <Share size={19} />
      </button>
      <dialog ref={dialog} aria-labelledby="rabbit-export-title" className="wrap-anywhere">
        <div className="mb-3 flex items-center gap-2">
          {png !== null && (
            <button
              className="soft -ml-2 shrink-0"
              aria-label="Back to export options"
              onClick={() => setPng(null)}
            >
              <ArrowLeft size={18} />
            </button>
          )}
          <h2 id="rabbit-export-title" className="flex-1 text-xl font-semibold tracking-tight">
            {png === null ? 'Export ' : 'QR code for '}
            {name}
          </h2>
          <button
            className="soft -mr-2 shrink-0"
            aria-label="Close"
            onClick={() => dialog.current?.close()}
          >
            <X size={18} />
          </button>
        </div>
        {png === null ? (
          <>
            <Link
              className="action min-h-12"
              to="/rabbits/$id/pedigree"
              params={recordParams(rabbit.id)}
              search
              onClick={() => dialog.current?.close()}
            >
              <FileText size={18} /> IAGARB PDF
              <ChevronRight className="ml-auto text-neutral-400" size={16} />
            </Link>
            <button className="action min-h-12" onClick={showQr}>
              <QrCode size={18} /> QR code
              <ChevronRight className="ml-auto text-neutral-400" size={16} />
            </button>
          </>
        ) : (
          <>
            {png && <img className="mx-auto my-3 w-60" src={png} alt={name + ' cage label'} />}
            <p className="mt-3 text-sm text-neutral-600">
              Only you can open this record. Sign in on the scanning device if prompted.
            </p>
            {png && (
              <div className="mt-5 flex justify-center">
                <a
                  className="btn"
                  href={png}
                  download={(name + ' - QR.png').replace(/[\\/:*?"<>|]/g, '')}
                >
                  <Download size={16} /> Download PNG
                </a>
              </div>
            )}
            {error && (
              <p className="mt-3 text-sm text-red-700" role="alert">
                {error}
              </p>
            )}
          </>
        )}
      </dialog>
    </>
  )
}
