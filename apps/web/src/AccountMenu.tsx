import { ArrowLeft, BookOpen, Download, LogOut, Settings, Upload } from 'lucide-react'
import { useId, useRef, useState } from 'react'
import { Link, useHydrated, useLoaderData } from '@tanstack/react-router'
import { useServerFn } from '@tanstack/react-start'
import { useRegister } from './Register'
import { signOut } from './herd.functions'

export function AccountMenu({ allowImport }: { allowImport: boolean }) {
  const { user, busy: saving } = useRegister()
  const admin = useLoaderData({ from: '__root__', select: (data) => data.session.admin })
  const hydrated = useHydrated()
  const logout = useServerFn(signOut)
  const id = useId()
  const trigger = useRef<HTMLButtonElement>(null)
  const dialog = useRef<HTMLDialogElement>(null)
  const [open, setOpen] = useState(false)
  const [fallback, setFallback] = useState<{ picture: string; src: string | null }>()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  function closeMenu() {
    const menu = dialog.current
    if (menu?.open) menu.close()
    else menu?.hidePopover?.()
  }

  const name = user.name.trim() || user.email
  const photo = fallback?.picture === user.picture ? fallback.src : user.picture
  function photoFailed() {
    if (user.picture) {
      // Both avatar images can fail together. Retry each source at most once.
      setFallback({
        picture: user.picture,
        src: photo === user.picture ? '/api/account-photo' : null,
      })
    }
  }
  const avatar = photo ? (
    <img
      key={photo}
      src={photo}
      referrerPolicy="no-referrer"
      alt=""
      className="size-full object-cover"
      ref={(image) => {
        // A server-rendered image can fail before React attaches the error handler.
        if (image?.complete && !image.naturalWidth) photoFailed()
      }}
      onError={photoFailed}
    />
  ) : (
    Array.from(name)[0]?.toUpperCase()
  )

  async function handleSignOut() {
    if (busy) return
    setBusy(true)
    setError('')
    try {
      await logout()
      location.replace('/')
    } catch {
      setBusy(false)
      setError('Could not sign out. Try again.')
    }
  }

  return (
    <>
      <button
        ref={trigger}
        popoverTarget={id}
        popoverTargetAction="show"
        aria-label="Account"
        aria-haspopup="dialog"
        aria-controls={id}
        aria-expanded={hydrated ? open : undefined}
        className="ml-auto grid size-11 shrink-0 place-items-center rounded-full hover:bg-neutral-100"
        onClick={(event) => {
          // Native popovers handle early taps. After hydration use a modal for focus management.
          event.preventDefault()
          setError('')
          dialog.current?.showModal()
          dialog.current?.focus({ preventScroll: true })
          setOpen(true)
        }}
      >
        <span className="avatar size-8 text-sm" role="img" aria-label={name}>
          {avatar}
        </span>
      </button>
      <dialog
        id={id}
        popover="auto"
        ref={(element) => {
          dialog.current = element
          if (element?.hidePopover && element.matches(':popover-open')) setOpen(true)
        }}
        aria-label="Account"
        className="account-menu outline-none!"
        onToggle={(event) => setOpen(event.newState === 'open')}
        onClick={(event) => {
          if (event.target === event.currentTarget) closeMenu()
        }}
        onClose={() => {
          setOpen(false)
          trigger.current?.focus({ preventScroll: true })
        }}
      >
        <div className="min-h-full px-4 sm:px-2 sm:py-2">
          <div className="flex h-14 items-center gap-1 border-b border-neutral-100 sm:hidden">
            <button
              popoverTarget={id}
              popoverTargetAction="hide"
              aria-label="Back"
              className="-ml-3 grid size-11 place-items-center rounded-full hover:bg-neutral-100"
              onClick={closeMenu}
            >
              <ArrowLeft size={19} />
            </button>
            <h2 className="font-semibold tracking-tight">Account</h2>
          </div>
          <div className="flex items-center gap-3 py-6 sm:px-3 sm:py-3">
            <span className="avatar size-12 sm:size-10 sm:text-sm" aria-hidden="true">
              {avatar}
            </span>
            <div className="min-w-0 wrap-anywhere">
              {user.name && <p className="font-medium sm:text-sm">{user.name}</p>}
              <p className="mt-0.5 text-sm text-neutral-500 sm:text-xs">{user.email}</p>
            </div>
          </div>
          <div className="border-t border-neutral-100 pt-2">
            <Link
              to="/settings"
              className="action max-sm:min-h-12 max-sm:px-1 max-sm:text-base"
              disabled={busy || saving}
              onClick={closeMenu}
            >
              <Settings size={17} />
              Settings
            </Link>
            <Link
              to="/export"
              reloadDocument
              className="action max-sm:min-h-12 max-sm:px-1 max-sm:text-base"
              disabled={busy}
              onClick={closeMenu}
            >
              <Upload size={17} />
              Export database
            </Link>
            {allowImport && (
              <Link
                to="/import"
                reloadDocument
                className="action max-sm:min-h-12 max-sm:px-1 max-sm:text-base"
                disabled={busy || saving}
                onClick={closeMenu}
              >
                <Download size={17} />
                Import database
              </Link>
            )}
            {!admin && (
              <a
                href="/docs"
                target="_blank"
                rel="noreferrer"
                className="action max-sm:min-h-12 max-sm:px-1 max-sm:text-base"
                onClick={closeMenu}
              >
                <BookOpen size={17} />
                Docs
              </a>
            )}
            <button
              className="action max-sm:min-h-12 max-sm:px-1 max-sm:text-base"
              disabled={!hydrated || busy}
              onClick={handleSignOut}
            >
              <LogOut size={17} />
              {busy ? 'Signing out…' : 'Sign out'}
            </button>
            {error && (
              <p role="alert" className="px-3 py-2 text-sm text-red-700">
                {error}
              </p>
            )}
          </div>
        </div>
      </dialog>
    </>
  )
}
