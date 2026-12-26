import { useRef, useState } from 'react'
import { useHydrated, useRouter } from '@tanstack/react-router'
import { Download, QrCode, X } from 'lucide-react'
import { label, type Animal } from '@rabbitry/core/model'
import { rabbitTarget } from './paths'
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

export function RabbitQr({ rabbit }: { rabbit: Animal }) {
  const { user } = useRegister()
  const router = useRouter()
  const hydrated = useHydrated()
  const dialog = useRef<HTMLDialogElement>(null)
  const [png, setPng] = useState('')
  const [error, setError] = useState('')
  const name = label(rabbit)

  async function open() {
    setError('')
    setPng('')
    dialog.current?.showModal()
    try {
      const { pathname } = router.buildLocation({ ...rabbitTarget(user.id, rabbit.id), search: {} })
      setPng(await cageLabel(new URL(pathname, window.location.origin).href, name))
    } catch {
      setError('Could not create the QR code. Try again or check the length of the rabbit ID.')
    }
  }

  return (
    <>
      <button className="soft max-sm:flex-1 max-sm:px-2" disabled={!hydrated} onClick={open}>
        <QrCode size={17} /> QR code
      </button>
      <dialog ref={dialog} aria-labelledby="rabbit-qr-title" className="wrap-anywhere">
        <div className="flex items-center justify-between gap-2">
          <h2 id="rabbit-qr-title" className="text-xl font-semibold tracking-tight">
            QR code for {name}
          </h2>
          <button
            className="soft -mr-2 shrink-0"
            aria-label="Close"
            onClick={() => dialog.current?.close()}
          >
            <X size={18} />
          </button>
        </div>
        {png && <img className="mx-auto my-3 w-60" src={png} alt={name + ' cage label'} />}
        <p className="mt-3 text-sm text-neutral-600">
          Only you can open this record. Sign in on the scanning device if prompted.
        </p>
        <div className="mt-5 flex justify-center">
          {png && (
            <a
              className="btn"
              href={png}
              download={(name + ' - QR.png').replace(/[\\/:*?"<>|]/g, '')}
            >
              <Download size={16} /> Download PNG
            </a>
          )}
        </div>
        {error && (
          <p className="mt-3 text-sm text-red-700" role="alert">
            {error}
          </p>
        )}
      </dialog>
    </>
  )
}
