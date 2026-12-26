import {
  ClientOnly,
  createRootRoute,
  HeadContent,
  Outlet,
  Scripts,
  useLocation,
} from '@tanstack/react-router'
import { use, type ReactNode } from 'react'
import { loadHerd } from '../herd.functions'
import { Register } from '../Register'
import { localSnapshot, seeded } from '../store'
import stylesheet from '../styles.css?url'

export const Route = createRootRoute({
  validateSearch: (search): { q?: string; filter?: string; limit?: number } => {
    const limit = Number(search.limit)
    return {
      q:
        typeof search.q === 'number' || typeof search.q === 'boolean'
          ? String(search.q)
          : typeof search.q === 'string' && search.q
            ? search.q
            : undefined,
      filter:
        typeof search.filter === 'string' &&
        ['active', 'archived', 'review'].includes(search.filter)
          ? search.filter
          : undefined,
      limit: Number.isSafeInteger(limit) && limit > 60 ? limit : undefined,
    }
  },
  loader: () => loadHerd(),
  staleTime: Infinity,
  headers: () => ({ 'Cache-Control': 'private, no-store', 'Referrer-Policy': 'no-referrer' }),
  head: () => ({
    meta: [
      { charSet: 'utf-8' },
      { name: 'viewport', content: 'width=device-width, initial-scale=1' },
      { title: 'Rabbitry' },
    ],
    links: [
      { rel: 'icon', href: '/rabbit.svg' },
      { rel: 'stylesheet', href: stylesheet },
    ],
  }),
  shellComponent: Document,
  component: Root,
})

function Document({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <head>
        <HeadContent />
      </head>
      <body>
        {children}
        <Scripts />
      </body>
    </html>
  )
}

function Root() {
  const { session, snapshot } = Route.useLoaderData()
  const home = useLocation({ select: (location) => location.pathname === '/' })
  const page = (
    <Register session={session} snapshot={snapshot}>
      <Outlet />
    </Register>
  )
  if (session.user) return page

  // The public welcome page can render immediately. A local record URL needs IndexedDB
  // before we can tell whether the record exists.
  return (
    <ClientOnly fallback={home && !seeded ? page : null}>
      <LocalRegister />
    </ClientOnly>
  )
}

function LocalRegister() {
  const { session, snapshot } = Route.useLoaderData()
  const saved = use(localSnapshot())
  return (
    <Register session={session} snapshot={saved ?? snapshot}>
      <Outlet />
    </Register>
  )
}
