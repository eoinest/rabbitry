import { useState, type ReactNode } from 'react'
import { Link, useHydrated, useLocation, useNavigate, useSearch } from '@tanstack/react-router'
import { ArrowLeft, Plus, Rabbit, Layers, Scissors } from 'lucide-react'
import type { Herd, Kind } from '@rabbitry/core/model'
import { Editor } from './Editor'
import { PedigreeView } from './Pedigree'
import { Records, Detail, sections, initialList } from './Records'
import { DataMenu } from './DataMenu'
import { useRegister } from './Register'
import { AccountMenu } from './AccountMenu'
import { lists, loginHref, rabbitTarget } from './paths'

const icons = { rabbits: Rabbit, litters: Layers, wool: Scissors }

function Transfer({ choose }: { choose: boolean }) {
  const { herd, busy, commit } = useRegister()
  const hydrated = useHydrated()
  const navigate = useNavigate()
  return (
    <DataMenu
      herd={herd}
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
  const { empty } = useRegister()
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
            <AccountMenu />
          </div>
        </div>
      </header>
      <main className={`mx-auto max-w-5xl px-4 sm:px-6 sm:py-12 ${editing ? 'pb-6' : 'py-5'}`}>
        {children}
      </main>
    </div>
  )
}

export function ListPage({ kind }: { kind: Kind }) {
  const { herd, empty, issues } = useRegister()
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
        <div className="flex min-h-[60dvh] flex-wrap content-center items-center justify-center gap-2">
          <Link className="btn" to="/rabbits/new">
            <Plus size={16} />
            Add rabbit
          </Link>
          <Transfer choose />
        </div>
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

export function RabbitPage({ id, userId }: { id: string; userId: string }) {
  const { herd, issues, user } = useRegister()
  const href = useLocation({ select: (location) => location.href })
  if (userId !== user.id)
    return (
      <main className="p-10 text-center">
        Record not found in this account.{' '}
        <a className="link" href={loginHref(href)}>
          Sign in with another account
        </a>
      </main>
    )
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
  const { herd, busy, issues, commit, user } = useRegister()
  const [error, setError] = useState('')
  const hydrated = useHydrated()
  const navigate = useNavigate()
  if (id && !herd[kind].some((row) => row.id === id)) return <Missing kind={kind} />
  function back() {
    if (id && kind === 'rabbits')
      return navigate({ ...rabbitTarget(user.id, id), search: true, replace: true })
    return navigate({ to: lists[kind], search: true, replace: true })
  }
  async function save(data: Herd) {
    setError('')
    try {
      await commit(data)
      if (kind === 'rabbits' && (!id || data.rabbits.some((r) => r.id === id))) {
        await navigate({
          ...rabbitTarget(user.id, id || data.rabbits.at(-1)!.id),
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
