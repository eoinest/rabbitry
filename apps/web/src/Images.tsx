import { useRef, useState } from 'react'
import { useHydrated, useRouter } from '@tanstack/react-router'
import { useServerFn } from '@tanstack/react-start'
import { ChevronLeft, ChevronRight, ImagePlus, Trash2, X } from 'lucide-react'
import { maxRabbitPhotos, maxUploadBytes } from '@rabbitry/core/model'
import { changeImage } from './herd.functions'
import { useRegister } from './Register'

const types = ['image/jpeg', 'image/png', 'image/webp']

// Fit large camera images into one Vercel request. The server still validates every file.
async function fitUpload(file: File, logo: boolean) {
  if (file.size <= maxUploadBytes) return file
  const image = await createImageBitmap(file)
  const canvas = document.createElement('canvas')
  try {
    const scale = Math.min(1, (logo ? 512 : 1600) / Math.max(image.width, image.height))
    canvas.width = Math.max(1, Math.round(image.width * scale))
    canvas.height = Math.max(1, Math.round(image.height * scale))
    canvas.getContext('2d')!.drawImage(image, 0, 0, canvas.width, canvas.height)
    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, 'image/webp', 0.92),
    )
    if (!blob || blob.size > maxUploadBytes) throw new Error('Choose a smaller image.')
    return blob
  } finally {
    image.close()
  }
}

export function Images({ rabbitId = null }: { rabbitId?: string | null }) {
  const { user, version, images } = useRegister()
  const logo = rabbitId === null
  const photos = images.filter((image) => image.rabbitId === rabbitId)
  const remaining = maxRabbitPhotos - photos.length
  const router = useRouter()
  const hydrated = useHydrated()
  const persist = useServerFn(changeImage)
  const file = useRef<HTMLInputElement>(null)
  const viewer = useRef<HTMLDialogElement>(null)
  const [index, setIndex] = useState(0)
  const [confirm, setConfirm] = useState(false)
  const [progress, setProgress] = useState('')
  const [error, setError] = useState('')
  const current = photos[index]
  const disabled = !hydrated || !!progress
  const action = !logo ? 'Add photos' : current ? 'Replace logo' : 'Upload logo'

  async function save(selection: File[] | string) {
    const changes = typeof selection === 'string' ? [selection] : selection
    if (disabled || !changes.length) return
    setError('')
    if (!logo && Array.isArray(selection) && selection.length > remaining) {
      setError(`Choose up to ${remaining} more ${remaining === 1 ? 'photo' : 'photos'}.`)
      return
    }
    if (Array.isArray(selection) && selection.some((item) => !types.includes(item.type))) {
      setError('Choose JPEG, PNG, or WebP images.')
      return
    }
    let nextVersion = version
    let refresh = false
    try {
      for (const [i, change] of changes.entries()) {
        const removing = typeof change === 'string'
        setProgress(removing ? 'Removing…' : `Uploading ${i + 1} of ${changes.length}…`)
        const data = new FormData()
        data.set('userId', user.id)
        data.set('version', String(nextVersion))
        if (rabbitId) data.set('rabbitId', rabbitId)
        data.set('change', removing ? change : await fitUpload(change, logo))
        const result = await persist({ data })
        if ('error' in result) {
          refresh = result.status === 401
          setError((i ? `${i} of ${changes.length} uploaded. ` : '') + result.error)
          return
        }
        nextVersion = result.version
      }
    } catch {
      setError('Could not save the image. Check the file and try again.')
    } finally {
      try {
        if (refresh || nextVersion !== version) await router.invalidate({ sync: true })
      } catch {
        setError('Could not refresh images. Reload to see your changes.')
      }
      setProgress('')
    }
  }

  function move(offset: number) {
    setIndex((index + offset + photos.length) % photos.length)
  }

  return (
    <section aria-label={logo ? 'Herd logo' : 'Photos'} className={logo ? '' : 'mt-5'}>
      <div className="flex flex-wrap items-center gap-x-3 text-sm">
        <span className={logo && current ? 'basis-full mb-2 sm:mb-0 sm:basis-auto' : 'font-medium'}>
          {logo ? 'Herd logo' : 'Photos'}
        </span>
        {logo && current && (
          <img
            className="size-14 rounded-lg object-contain"
            src={'/api/images/' + current.id}
            alt="Current herd logo"
          />
        )}
        {!logo && (
          <span className="text-neutral-500">
            {photos.length} / {maxRabbitPhotos}
          </span>
        )}
        <input
          hidden
          ref={file}
          type="file"
          multiple={!logo}
          accept={types.join(',')}
          aria-label={action}
          disabled={disabled || (!logo && !remaining)}
          onChange={(event) => {
            const files = Array.from(event.target.files ?? [])
            event.target.value = ''
            void save(files)
          }}
        />
        {progress ? (
          <span className="ml-auto text-neutral-600" role="status">
            {progress}
          </span>
        ) : (
          <>
            {(logo || remaining > 0) && (
              <button
                type="button"
                className={logo ? 'soft -mr-3 ml-auto' : 'soft ml-auto'}
                disabled={disabled}
                onClick={() => file.current?.click()}
              >
                <ImagePlus size={17} /> {action}
              </button>
            )}
            {logo && current && (
              <button
                type="button"
                aria-label="Remove logo"
                title="Remove logo"
                className="soft -mr-3 text-red-700"
                disabled={disabled}
                onClick={() => {
                  setConfirm(true)
                  viewer.current?.showModal()
                }}
              >
                <Trash2 size={17} />
              </button>
            )}
          </>
        )}
      </div>
      {error && (
        <p role="alert" className="mt-2 text-sm font-normal text-red-700">
          {error}
        </p>
      )}
      {!logo && photos.length > 0 && (
        <div className="mt-2 grid grid-cols-4 gap-2 sm:grid-cols-6">
          {photos.map(({ id }, i) => (
            <button
              key={id}
              type="button"
              className="aspect-square overflow-hidden rounded-lg bg-neutral-100 hover:opacity-80"
              disabled={disabled}
              onClick={() => {
                setIndex(i)
                setConfirm(false)
                viewer.current?.showModal()
              }}
            >
              <img
                src={'/api/images/' + id}
                loading="lazy"
                className="size-full object-cover"
                alt={`View photo ${i + 1}`}
              />
            </button>
          ))}
        </div>
      )}
      <dialog
        ref={viewer}
        aria-label={logo ? 'Remove herd logo' : 'Rabbit photos'}
        className="image-viewer"
        onKeyDown={(event) => {
          if (!confirm && event.key === 'ArrowLeft') move(-1)
          if (!confirm && event.key === 'ArrowRight') move(1)
        }}
        onClose={() => setConfirm(false)}
      >
        {current && (
          <>
            <div className="mb-3 flex items-center justify-between">
              <span className="text-sm font-medium">
                {logo ? 'Herd logo' : `Photo ${index + 1} of ${photos.length}`}
              </span>
              <button
                type="button"
                className="soft -mr-3"
                aria-label="Close"
                onClick={() => viewer.current?.close()}
              >
                <X size={20} />
              </button>
            </div>
            <img
              loading="lazy"
              className="max-h-[55dvh] w-full rounded-lg object-contain"
              alt={logo ? 'Logo' : 'Rabbit'}
              src={'/api/images/' + current.id}
            />
            <div className="mt-4 flex flex-wrap items-center justify-end gap-2">
              {confirm ? (
                <>
                  <span className="mr-auto text-sm">Remove this {logo ? 'logo' : 'photo'}?</span>
                  <button
                    type="button"
                    className="soft"
                    onClick={() => (logo ? viewer.current?.close() : setConfirm(false))}
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    className="btn bg-red-700! hover:bg-red-800!"
                    disabled={disabled}
                    onClick={() => {
                      viewer.current?.close()
                      void save(current.id)
                    }}
                  >
                    Remove
                  </button>
                </>
              ) : (
                <>
                  <button
                    type="button"
                    className="soft mr-auto -ml-3 text-red-700"
                    onClick={() => setConfirm(true)}
                  >
                    Remove photo
                  </button>
                  {photos.length > 1 && (
                    <>
                      <button
                        type="button"
                        className="soft"
                        aria-label="Previous photo"
                        onClick={() => move(-1)}
                      >
                        <ChevronLeft size={20} />
                      </button>
                      <button
                        type="button"
                        className="soft"
                        aria-label="Next photo"
                        onClick={() => move(1)}
                      >
                        <ChevronRight size={20} />
                      </button>
                    </>
                  )}
                </>
              )}
            </div>
          </>
        )}
      </dialog>
    </section>
  )
}
