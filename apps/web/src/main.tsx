import { createRoot } from 'react-dom/client'
import { useState, useMemo } from 'react'
import { LogOut, Plus } from 'lucide-react'
import type { Herd, Kind } from '@rabbitry/core/model'
import { review } from '@rabbitry/core/review'
import { Editor } from './Editor'
import { PedigreeView } from './Pedigree'
import { Records, Detail, sections } from './Records'
import { DataMenu } from './DataMenu'
import { openStore, save, logout, type Session, type Snapshot } from './store'
import './styles.css'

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
          onError={() => setFailed(true)}
        />
      ) : (
        Array.from(name)[0]?.toUpperCase()
      )}
    </span>
  )
}

function App({ session, snapshot }: { session: Session; snapshot: Snapshot }) {
  const [saved, setSaved] = useState(snapshot)
  const [kind, setKind] = useState<Kind>('rabbits')
  const [page, setPage] = useState<'list' | 'edit' | 'detail' | 'pedigree'>('list')
  const [id, setId] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const herd = saved.data
  const issues = useMemo(() => review(herd), [herd])
  const empty =
    !herd.rabbits.length && !herd.litters.length && !herd.wool.length && !herd.originalXml
  const landing = empty && page === 'list' && !session.user
  function home(k: Kind = 'rabbits') {
    setKind(k)
    setPage('list')
    setId('')
    setError('')
  }
  function open(key: string) {
    setId(key)
    setPage(key && kind === 'rabbits' ? 'detail' : 'edit')
    window.scrollTo(0, 0)
  }
  async function commit(data: Herd, replace = false) {
    setBusy(true)
    setError('')
    try {
      setSaved(await save(session, saved.version, data))
      const deleted = kind === 'rabbits' && id && !data.rabbits.some((rabbit) => rabbit.id === id)
      if (replace || deleted) home()
      else if (kind === 'rabbits') open(id || data.rabbits.at(-1)!.id)
      else home(kind)
    } catch (e) {
      setError(String(e))
      if (replace) throw e
    } finally {
      setBusy(false)
    }
  }
  if (page === 'pedigree')
    return <PedigreeView herd={herd} id={id} onBack={() => setPage('detail')} />
  const menu = (choose: boolean) => (
    <DataMenu
      herd={herd}
      cloud={!!session.user}
      onImport={(data) => commit(data, true)}
      choose={choose}
      busy={busy}
    />
  )
  return (
    <>
      <header className="border-b border-neutral-100">
        <div className="mx-auto flex h-16 max-w-5xl items-center gap-2 px-4 sm:gap-5 sm:px-6">
          <button
            className="flex items-center gap-2 text-lg font-semibold tracking-tight"
            aria-label="Rabbitry home"
            onClick={() => home()}
          >
            <img src="/rabbit.svg" width="27" height="27" alt="" />
            <span className={empty ? '' : 'hidden sm:inline'}>Rabbitry</span>
          </button>
          {!empty && (
            <nav className="flex gap-1">
              {(Object.keys(sections) as Kind[]).map((k) => (
                <button
                  className="rounded-lg px-2 py-2 text-sm text-neutral-500 hover:bg-neutral-50 aria-pressed:font-medium aria-pressed:text-neutral-950"
                  key={k}
                  aria-pressed={k === kind}
                  onClick={() => home(k)}
                >
                  {sections[k]}
                </button>
              ))}
            </nav>
          )}
          <div className="ml-auto flex items-center gap-1">
            {!empty && page !== 'edit' && menu(false)}
            {session.user && <UserIcon user={session.user} />}
            {session.user ? (
              <button
                className="soft w-10 px-2 sm:w-auto"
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
      <main className="mx-auto max-w-5xl px-4 py-8 sm:px-6 sm:py-12">
        {error && (
          <p role="alert" className="mb-4 text-sm text-red-700">
            {error}
          </p>
        )}
        {page === 'edit' ? (
          <div className="mx-auto max-w-3xl">
            {issues
              .filter((i) => i.id === id && i.kind === kind)
              .map((i) => (
                <p key={i.message} className="mb-2 text-sm text-amber-800">
                  {i.message}
                </p>
              ))}
            <Editor
              key={kind + ':' + id}
              kind={kind}
              herd={herd}
              id={id}
              busy={busy}
              onCancel={() => (id && kind === 'rabbits' ? open(id) : home(kind))}
              onSave={(data) => void commit(data)}
            />
          </div>
        ) : page === 'detail' ? (
          <Detail
            herd={herd}
            id={id}
            issues={issues}
            go={open}
            edit={() => setPage('edit')}
            pedigree={() => setPage('pedigree')}
            back={() => home()}
          />
        ) : empty ? (
          <div className="flex min-h-[60dvh] flex-wrap content-center items-center justify-center gap-2">
            <button
              className="btn"
              onClick={() => {
                setKind('rabbits')
                open('')
              }}
            >
              <Plus size={16} />
              Add rabbit
            </button>
            {menu(true)}
          </div>
        ) : (
          <Records key={kind} herd={herd} kind={kind} open={open} issues={issues} />
        )}
        {landing && (
          <footer className="mt-10 text-center text-xs text-neutral-500">
            <a href="https://github.com/eoinest/rabbitry" className="hover:underline">
              Free and open source
            </a>
          </footer>
        )}
        {session.user && (
          <footer className="mt-10 text-xs text-neutral-500">
            Signed in as {session.user.email}
          </footer>
        )}
      </main>
    </>
  )
}
const root = createRoot(document.getElementById('root')!)
openStore()
  .then((props) => root.render(<App {...props} />))
  .catch(() =>
    root.render(
      <main className="p-10 text-center">
        Could not load your records.{' '}
        <button className="link" onClick={() => location.reload()}>
          Try again
        </button>
      </main>,
    ),
  )
