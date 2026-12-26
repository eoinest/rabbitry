import { useState, type ReactNode } from 'react'
import { Link, useHydrated, useNavigate, useSearch } from '@tanstack/react-router'
import { useServerFn } from '@tanstack/react-start'
import { ArrowLeft, LogOut, Plus, Rabbit, Layers, Scissors } from 'lucide-react'
import type { Herd, Kind } from '@rabbitry/core/model'
import { Editor } from './Editor'
import { PedigreeView } from './Pedigree'
import { Records, Detail, sections, initialList } from './Records'
import { DataMenu } from './DataMenu'
import { useRegister } from './Register'
import { signOut } from './herd.functions'
import { lists, recordParams } from './paths'
import type { Session } from './store'

function UserIcon({ user }: { user: NonNullable<Session['user']> }) {
  const [failed, setFailed] = useState(false)
  const name = user.name.trim() || user.email
  return (
    <span
      className="flex size-8 shrink-0 items-center justify-center overflow-hidden rounded-full bg-neutral-100 text-sm font-medium text-neutral-700"
      role="img"
      aria-label={name}
      title={user.email}
    >
      {user.picture && !failed ? (
        <img
          src={user.picture}
          alt=""
          referrerPolicy="no-referrer"
          className="size-full object-cover"
          ref={(image) => {
            // The photo may have failed before hydration attached the error handler.
            if (image?.complete && !image.naturalWidth) setFailed(true)
          }}
          onError={() => setFailed(true)}
        />
      ) : (
        Array.from(name)[0]?.toUpperCase()
      )}
    </span>
  )
}

const icons = { rabbits: Rabbit, litters: Layers, wool: Scissors }

function Transfer({ choose }: { choose: boolean }) {
  const { session, herd, busy, commit } = useRegister()
  const hydrated = useHydrated()
  const navigate = useNavigate()
  return (
    <DataMenu
      herd={herd}
      cloud={!!session.user}
      onImport={async (data) => {
        await commit(data)
        await navigate({ to: '/rabbits', replace: true })
      }}
      choose={choose}
      busy={busy || !hydrated}
    />
  )
}

function Frame({
  kind,
  editing,
  detail,
  children,
}: {
  kind: Kind
  editing?: boolean
  detail?: boolean
  children: ReactNode
}) {
  const { session, empty } = useRegister()
  const [error, setError] = useState('')
  const hydrated = useHydrated()
  const logout = useServerFn(signOut)
  return (
    <div className={!empty && !editing ? 'with-tabs' : ''}>
      <header className={`border-b border-neutral-100 ${editing ? 'max-sm:hidden' : ''}`}>
        <div className="mx-auto flex h-14 max-w-5xl sm:h-16 items-center gap-2 px-4 sm:gap-5 sm:px-6">
          {detail && (
            <Link className="soft -ml-3 sm:hidden" to="/rabbits" search>
              <ArrowLeft size={17} /> Rabbits
            </Link>
          )}
          <Link
            className={`flex items-center gap-2 text-lg font-semibold tracking-tight ${detail ? 'max-sm:hidden' : ''}`}
            aria-label="Rabbitry home"
            to="/"
          >
            <img src="/rabbit.svg" width="27" height="27" alt="" />
            <span>Rabbitry</span>
          </Link>
          {!empty && (
            <nav className="record-tabs flex gap-1">
              {(['rabbits', 'litters', 'wool'] as const).map((k) => {
                const Icon = icons[k]
                return (
                  <Link
                    className="rounded-lg px-2 py-2 text-sm text-neutral-500 hover:bg-neutral-50 aria-[current=page]:font-medium aria-[current=page]:text-neutral-950"
                    key={k}
                    aria-current={k === kind ? 'page' : undefined}
                    to={lists[k]}
                    search={detail && k === kind ? true : {}}
                  >
                    <Icon size={20} strokeWidth={1.7} className="sm:hidden" />
                    {sections[k]}
                  </Link>
                )
              })}
            </nav>
          )}
          <div className="ml-auto flex items-center gap-1">
            {!empty && !editing && <Transfer choose={false} />}
            {session.user && <UserIcon user={session.user} />}
            {session.user ? (
              <button
                className="soft w-10 px-2 sm:w-auto"
                disabled={!hydrated}
                title="Sign out"
                onClick={async () => {
                  try {
                    await logout()
                    location.replace('/')
                  } catch (e) {
                    setError(String(e))
                  }
                }}
              >
                <LogOut className="sm:hidden" size={17} aria-hidden="true" />
                <span className="sr-only sm:not-sr-only">Sign out</span>
              </button>
            ) : session.configured ? (
              <a className="soft" href="/api/login">
                Sign in<span className="hidden sm:inline"> with Google</span>
              </a>
            ) : null}
          </div>
        </div>
      </header>
      <main className={`mx-auto max-w-5xl px-4 sm:px-6 sm:py-12 ${editing ? 'pb-6' : 'py-5'}`}>
        {error && (
          <p role="alert" className="mb-4 text-sm text-red-700">
            {error}
          </p>
        )}
        {children}
        {session.user && (
          <footer className="mt-10 text-xs text-neutral-500">
            Signed in as {session.user.email}
          </footer>
        )}
      </main>
    </div>
  )
}

export function ListPage({ kind }: { kind: Kind }) {
  const { herd, empty, issues, session } = useRegister()
  const navigate = useNavigate()
  const search = useSearch({ from: '__root__' })
  const list = {
    query: search.q ?? '',
    filter: search.filter ? search.filter[0].toUpperCase() + search.filter.slice(1) : 'All',
    limit: search.limit ?? initialList.limit,
  }
  return (
    <Frame kind={kind}>
      {empty && kind === 'rabbits' ? (
        <>
          <div className="flex min-h-[60dvh] flex-wrap content-center items-center justify-center gap-2">
            <Link className="btn" to="/rabbits/new">
              <Plus size={16} />
              Add rabbit
            </Link>
            <Transfer choose />
          </div>
          {!session.user && (
            <footer className="mt-7 text-center text-xs text-neutral-500 sm:mt-10">
              <a href="https://github.com/eoinest/rabbitry" className="hover:underline">
                Free and open source
              </a>
            </footer>
          )}
        </>
      ) : (
        <Records
          list={list}
          setList={(next) =>
            void navigate({
              to: lists[kind],
              search: (prev) => ({
                ...prev,
                q: next.query || undefined,
                filter: next.filter === 'All' ? undefined : next.filter.toLowerCase(),
                limit: next.limit === initialList.limit ? undefined : next.limit,
              }),
              replace: next.filter === list.filter,
              resetScroll: false,
            })
          }
          herd={herd}
          kind={kind}
          issues={issues}
        />
      )}
    </Frame>
  )
}

function Missing({ kind }: { kind: Kind }) {
  return (
    <main className="p-10 text-center">
      Record not found.{' '}
      <Link className="link" to={lists[kind]} search>
        Back to {sections[kind]}
      </Link>
    </main>
  )
}

export function RabbitPage({ id }: { id: string }) {
  const { herd, issues } = useRegister()
  if (!herd.rabbits.some((row) => row.id === id)) return <Missing kind="rabbits" />
  return (
    <Frame kind="rabbits" detail>
      <Detail herd={herd} id={id} issues={issues} />
    </Frame>
  )
}

export function PedigreePage({ id }: { id: string }) {
  const { herd } = useRegister()
  if (!herd.rabbits.some((row) => row.id === id)) return <Missing kind="rabbits" />
  return <PedigreeView key={id} herd={herd} id={id} />
}

export function EditPage({ kind, id = '' }: { kind: Kind; id?: string }) {
  const { herd, busy, issues, commit } = useRegister()
  const [error, setError] = useState('')
  const hydrated = useHydrated()
  const navigate = useNavigate()
  if (id && !herd[kind].some((row) => row.id === id)) return <Missing kind={kind} />
  function back() {
    if (id && kind === 'rabbits')
      return navigate({ to: '/rabbits/$id', params: recordParams(id), search: true, replace: true })
    return navigate({ to: lists[kind], search: true, replace: true })
  }
  async function save(data: Herd) {
    setError('')
    try {
      await commit(data)
      if (kind === 'rabbits' && (!id || data.rabbits.some((r) => r.id === id))) {
        await navigate({
          to: '/rabbits/$id',
          params: recordParams(id || data.rabbits.at(-1)!.id),
          search: true,
          replace: true,
        })
      } else await navigate({ to: lists[kind], search: true, replace: true })
    } catch (e) {
      setError(String(e))
    }
  }

  return (
    <Frame kind={kind} editing>
      <div className="mx-auto max-w-3xl">
        <Editor
          warnings={issues.filter((i) => i.id === id && i.kind === kind).map((i) => i.message)}
          key={kind + ':' + id}
          saveError={error}
          kind={kind}
          herd={herd}
          id={id}
          busy={busy || !hydrated}
          onCancel={back}
          onSave={(data) => void save(data)}
        />
      </div>
    </Frame>
  )
}
