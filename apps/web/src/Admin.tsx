import { ArrowRight, ChevronLeft, ChevronRight, LogOut, Search, ShieldCheck } from 'lucide-react'
import { useRef, useState, useSyncExternalStore, type ReactNode } from 'react'
import { useHydrated } from '@tanstack/react-router'
import { useServerFn } from '@tanstack/react-start'
import { searchAccounts, switchAccount } from './admin.functions'
import { signOut } from './herd.functions'
import { useRegister } from './Register'

type Directory = NonNullable<Awaited<ReturnType<typeof searchAccounts>>>
type Account = Directory['accounts'][number]
const formatDate = new Intl.DateTimeFormat('en-US', { dateStyle: 'medium', timeZone: 'UTC' })

function useAccountSwitch() {
  const change = useServerFn(switchAccount)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  async function run(id: string, enter: boolean) {
    if (busy) return
    setBusy(true)
    setError('')
    try {
      if (await change({ data: { id, enter } })) {
        // Discard all cached routes, queries, and in-memory drafts across identities.
        location.replace('/')
        return
      }
      setError('Access changed. Reload to continue.')
    } catch {
      setError('Could not switch accounts. Try again.')
    }
    setBusy(false)
  }
  return { run, busy, error, setError }
}

export function AdminDashboard({
  initial,
  pageSize,
  email,
}: {
  initial: Directory
  pageSize: number
  email: string
}) {
  const hydrated = useHydrated()
  const search = useServerFn(searchAccounts)
  const logout = useServerFn(signOut)
  const change = useAccountSwitch()
  const dialog = useRef<HTMLDialogElement>(null)
  const [selected, setSelected] = useState<Account>()
  const [results, setResults] = useState({ ...initial, query: '', page: 0 })
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')
  const disabled = !hydrated || pending || change.busy
  const { total, accounts, page, query } = results
  const start = page * pageSize

  async function find(query: string, page: number) {
    if (disabled) return
    setPending(true)
    setError('')
    try {
      const result = await search({ data: { query, page } })
      if (result) setResults({ ...result, query, page })
      else location.replace('/')
    } catch {
      setError('Could not load accounts. Try again.')
    } finally {
      setPending(false)
    }
  }

  async function leave() {
    if (disabled) return
    setPending(true)
    try {
      await logout()
      location.replace('/')
    } catch {
      setError('Could not sign out. Try again.')
      setPending(false)
    }
  }

  return (
    <>
      <header className="border-b border-neutral-200">
        <div className="mx-auto flex h-16 max-w-5xl items-center gap-2 px-4 sm:px-6">
          <img src="/rabbit.svg" width="27" height="27" alt="" />
          <span className="text-lg font-semibold tracking-tight">RabbitTree</span>
          <span className="rounded-full bg-neutral-100 px-2.5 py-1 text-xs font-medium">Admin</span>
          <span className="ml-auto text-sm text-neutral-500 max-sm:hidden">{email}</span>
          <button className="soft -mr-3 max-sm:ml-auto" disabled={disabled} onClick={leave}>
            <LogOut size={16} /> Sign out
          </button>
        </div>
      </header>
      <main className="mx-auto max-w-5xl px-4 py-6 sm:px-6 sm:py-12">
        <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
          <h1 className="text-2xl font-semibold tracking-tight">
            Accounts <span className="ml-1 text-lg font-normal text-neutral-500">{total}</span>
          </h1>
          <form
            role="search"
            method="post"
            className="flex w-full gap-2 sm:w-[26rem]"
            onSubmit={(event) => {
              event.preventDefault()
              void find(String(new FormData(event.currentTarget).get('query') ?? '').trim(), 0)
            }}
          >
            <label className="flex min-w-0 flex-1 items-center gap-2 rounded-full border border-neutral-300 px-4 focus-within:border-neutral-900">
              <Search size={17} className="shrink-0 text-neutral-500" />
              <input
                type="search"
                name="query"
                aria-label="Search accounts"
                maxLength={254}
                placeholder="Name, email, farm, or ID"
                className="min-w-0 flex-1 text-sm outline-none!"
              />
            </label>
            <button className="btn" disabled={disabled}>
              Search
            </button>
          </form>
        </div>
        {error && (
          <p role="alert" className="mb-4 text-sm text-red-700">
            {error}
          </p>
        )}
        <div className="hidden grid-cols-[2fr_1.3fr_1fr_7rem] gap-4 pb-3 text-xs font-medium text-neutral-500 sm:grid">
          <span>Account</span>
          <span>Farm</span>
          <span>Herd updated</span>
        </div>
        <ul
          aria-label="Accounts"
          aria-busy={pending}
          className="divide-y divide-neutral-100 border-y border-neutral-200"
        >
          {accounts.map((account) => (
            <li
              key={account.id}
              className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-1 py-4 text-sm wrap-anywhere sm:grid-cols-[2fr_1.3fr_1fr_7rem]"
            >
              <div className="flex min-w-0 items-center gap-3">
                <span className="avatar size-10 max-sm:hidden" aria-hidden="true">
                  {(account.name || account.email || account.farm || '#')[0].toUpperCase()}
                </span>
                <div className="min-w-0">
                  <div className="font-medium">{account.name || account.farm || 'Account'}</div>
                  <div className="text-neutral-500">{account.email || account.id}</div>
                </div>
              </div>
              <span className="col-start-1 text-neutral-600 sm:col-auto">
                {account.farm || <span className="max-sm:hidden">—</span>}
              </span>
              <span className="text-neutral-500 max-sm:hidden">
                {account.updatedAt ? formatDate.format(account.updatedAt) : 'No herd yet'}
              </span>
              <button
                className="soft col-start-2 row-span-2 row-start-1 justify-self-end border border-neutral-200 sm:col-auto sm:row-auto"
                disabled={disabled}
                aria-label={'Open ' + (account.email || account.id)}
                onClick={() => {
                  change.setError('')
                  setSelected(account)
                  dialog.current?.showModal()
                }}
              >
                Open <ArrowRight size={16} />
              </button>
            </li>
          ))}
        </ul>
        {!accounts.length && (
          <p role="status" className="py-10 text-center text-sm text-neutral-500">
            No accounts found.
          </p>
        )}
        {total > pageSize && (
          <nav
            aria-label="Account pages"
            className="mt-4 flex items-center justify-end gap-2 text-sm"
          >
            <span className="mr-2 text-neutral-500">
              {start + 1}–{start + accounts.length} of {total}
            </span>
            <button
              className="soft"
              aria-label="Previous page"
              disabled={disabled || !page}
              onClick={() => find(query, page - 1)}
            >
              <ChevronLeft size={18} />
            </button>
            <button
              className="soft"
              aria-label="Next page"
              disabled={disabled || start + pageSize >= total}
              onClick={() => find(query, page + 1)}
            >
              <ChevronRight size={18} />
            </button>
          </nav>
        )}
        <dialog
          ref={dialog}
          aria-labelledby="confirm-access"
          onCancel={(event) => {
            if (change.busy) event.preventDefault()
          }}
        >
          <h2 id="confirm-access" className="text-lg font-semibold tracking-tight">
            Open account?
          </h2>
          <div className="mt-4 wrap-anywhere text-sm font-medium">
            {selected?.email || selected?.id}
          </div>
          <p className="mt-2 text-sm text-neutral-600">
            You’ll have up to 15 minutes. Changes you save will affect this account. Your access is
            logged.
          </p>
          {change.error && (
            <p className="mt-3 text-sm text-red-700" role="alert">
              {change.error}
            </p>
          )}
          <div className="mt-6 flex justify-end gap-2">
            <button className="soft" disabled={disabled} onClick={() => dialog.current?.close()}>
              Cancel
            </button>
            <button
              className="btn"
              disabled={disabled || !selected}
              onClick={() => selected && change.run(selected.id, true)}
            >
              Open account
            </button>
          </div>
        </dialog>
      </main>
    </>
  )
}

export function AdminVisit({ until, children }: { until: Date; children: ReactNode }) {
  const { user, busy } = useRegister()
  const change = useAccountSwitch()
  const hydrated = useHydrated()
  const expired = useSyncExternalStore(
    (notify) => {
      const timer = window.setTimeout(notify, Math.max(0, until.getTime() - Date.now()))
      return () => window.clearTimeout(timer)
    },
    () => Date.now() >= until.getTime(),
    () => false,
  )
  if (expired)
    return (
      <main className="p-10 text-center">
        Account access expired.{' '}
        <a href="/" className="link">
          Return to admin
        </a>
      </main>
    )
  return (
    <div className="admin-visit">
      <aside aria-label="Admin access" className="sticky top-0 z-20 bg-amber-100 text-amber-950">
        <div className="mx-auto flex h-14 max-w-5xl items-center gap-2 px-4 text-sm sm:px-6">
          <ShieldCheck size={18} className="shrink-0 max-sm:hidden" />
          <span className="min-w-0 truncate">
            <strong>Acting as</strong> {user.email || user.id}
          </span>
          <button
            className="soft ml-auto shrink-0 bg-white"
            disabled={!hydrated || busy || change.busy}
            onClick={() => change.run(user.id, false)}
          >
            Exit account
          </button>
        </div>
        {change.error && (
          <p className="pb-2 text-center text-sm" role="alert">
            {change.error}{' '}
            <a className="link" href="/">
              Reload
            </a>
          </p>
        )}
      </aside>
      {children}
    </div>
  )
}
