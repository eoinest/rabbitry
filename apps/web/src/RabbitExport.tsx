import { useRef, useState } from 'react'
import { useHydrated, useRouter } from '@tanstack/react-router'
import { ArrowLeft, ChevronRight, Download, QrCode, X } from 'lucide-react'
import { label, type Animal } from '@rabbitry/core/model'
import { rabbitTarget } from './paths'
import { preparePedigree } from './lib/pedigree'
import { downloadPedigreePdf, type PdfFormat } from './lib/pdf'
import { PedigreePreview } from './components/PedigreePreview'
import { formatGender } from '@pedigree/iagarb'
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
  const { user, herd, contact } = useRegister()
  const router = useRouter()
  const hydrated = useHydrated()
  const dialog = useRef<HTMLDialogElement>(null)
  const [qr, setQr] = useState<{ png?: string; error?: string } | null>(null)
  const [pdfError, setPdfError] = useState('')
  const [downloading, setDownloading] = useState(false)
  const [cycle, setCycle] = useState(false)
  const name = label(rabbit)

  function closeExport() {
    const panel = dialog.current
    if (panel?.open) panel.close()
    else panel?.hidePopover?.()
  }

  async function downloadPdf(format: PdfFormat) {
    if (downloading) return
    setDownloading(true)
    setCycle(false)
    setPdfError('')
    try {
      const prepared = preparePedigree(
        herd,
        rabbit.id,
        format === 'Horizontal tree' ? contact : undefined,
      )
      if (!prepared) throw new Error('Rabbit not found.')
      const { name, address, phone } = contact
      await downloadPedigreePdf(prepared.pedigree, format, { name, address, phone })
      if (prepared.cycle) setCycle(true)
      else closeExport()
    } catch (e) {
      setPdfError(e instanceof Error ? e.message : 'Could not create this PDF.')
    } finally {
      setDownloading(false)
    }
  }

  async function showQr() {
    setPdfError('')
    setCycle(false)
    setQr({})
    try {
      const { pathname } = router.buildLocation({ ...rabbitTarget(user.id, rabbit.id), search: {} })
      const png = await cageLabel(new URL(pathname, window.location.origin).href, name)
      // The user may already have returned to the export options while the QR library loaded.
      setQr((current) => current && { png })
    } catch {
      const message = 'Could not create the QR code. Try again.'
      setQr((current) => current && { error: message })
    }
  }

  return (
    <>
      <button
        className="soft h-11 min-w-28 bg-neutral-100 text-neutral-900 hover:bg-neutral-200 max-sm:flex-1"
        aria-haspopup="dialog"
        popoverTarget="rabbit-export"
        popoverTargetAction="show"
        onClick={(event) => {
          // The native popover handles early taps. Once interactive, keep focus inside the modal.
          event.preventDefault()
          setQr(null)
          setCycle(false)
          setPdfError('')
          dialog.current?.showModal()
        }}
      >
        Export
      </button>
      <dialog
        id="rabbit-export"
        popover="auto"
        ref={dialog}
        aria-labelledby={qr ? 'rabbit-qr-title' : 'rabbit-export-title'}
        className="wrap-anywhere"
      >
        {/* Both views size the same grid cell, including while the QR library loads. */}
        <div className="grid">
          <button
            className="soft col-start-1 row-start-1 z-10 -mr-2 self-start justify-self-end"
            aria-label="Close"
            popoverTarget="rabbit-export"
            popoverTargetAction="hide"
            onClick={closeExport}
          >
            <X size={18} />
          </button>
          <div className="col-start-1 row-start-1 flex flex-col inert:invisible" inert={!!qr}>
            <h2
              id="rabbit-export-title"
              className="mr-11 mb-3 flex min-h-10 items-center text-xl font-semibold tracking-tight max-sm:min-h-11"
            >
              Export {name}
            </h2>
            {(['IAGARB', 'Horizontal tree'] as const).map((format) => (
              <button
                key={format}
                className="action grow gap-4 py-3"
                aria-label={`Download ${format} PDF`}
                disabled={!hydrated || downloading}
                onClick={() => downloadPdf(format)}
              >
                <PedigreePreview format={format} gender={formatGender(rabbit.sex)} />
                <span className="flex-1 font-medium">
                  {format} PDF
                  <span className="mt-0.5 block text-xs font-normal text-neutral-500">
                    {format === 'IAGARB'
                      ? 'Judging, points, and wool'
                      : contact.address || contact.phone || contact.farmAddress
                        ? 'Includes your contact details'
                        : 'Three generations in color'}
                  </span>
                </span>
                <Download className="shrink-0 text-neutral-500" size={16} />
              </button>
            ))}
            <hr className="my-2 border-neutral-100" />
            <button
              className="action min-h-12 grow"
              disabled={!hydrated || downloading}
              onClick={showQr}
            >
              <QrCode size={18} /> QR code
              <ChevronRight className="ml-auto text-neutral-400" size={16} />
            </button>
            {cycle && (
              <p role="status" className="mt-3 text-sm text-amber-800">
                The PDF leaves repeated ancestors blank where parent links form a loop.
              </p>
            )}
            {pdfError && (
              <p className="mt-3 text-sm text-red-700" role="alert">
                {pdfError}
              </p>
            )}
          </div>
          <div className="col-start-1 row-start-1 inert:invisible" inert={!qr}>
            <div className="mr-11 mb-3 flex items-center gap-2">
              <button
                className="soft -ml-2 shrink-0"
                aria-label="Back to export options"
                onClick={() => setQr(null)}
              >
                <ArrowLeft size={18} />
              </button>
              <h2 id="rabbit-qr-title" className="text-xl font-semibold tracking-tight">
                QR code for {name}
              </h2>
            </div>
            <div className="flex h-64 max-h-[40dvh] items-center justify-center">
              {qr?.png && (
                <img className="size-full object-contain" src={qr.png} alt={name + ' cage label'} />
              )}
              {qr?.error && (
                <p className="text-sm text-red-700" role="alert">
                  {qr.error}
                </p>
              )}
            </div>
            <p className="mt-3 text-sm text-neutral-600">
              Only you can open this record. Sign in on the scanning device if prompted.
            </p>
            <div className="mt-5 flex justify-center">
              <a
                className="btn inert:invisible"
                inert={!qr?.png}
                href={qr?.png}
                download={(name + ' - QR.png').replace(/[\\/:*?"<>|]/g, '')}
              >
                <Download size={16} /> Download PNG
              </a>
            </div>
          </div>
        </div>
      </dialog>
    </>
  )
}
