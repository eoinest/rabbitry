import {
  createRootRouteWithContext,
  HeadContent,
  Outlet,
  Scripts,
  useLocation,
} from '@tanstack/react-router'
import type { QueryClient } from '@tanstack/react-query'
import type { ReactNode } from 'react'
import { loadHerd } from '../herd.functions'
import { loginHref, type ListSearch } from '../paths'
import { Register, unitsKey } from '../Register'
import stylesheet from '../styles.css?url'

export const Route = createRootRouteWithContext<{ queryClient: QueryClient }>()({
  validateSearch: (search): ListSearch => {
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
  loader: async ({ context }) => {
    const result = await loadHerd()
    if (result.session.user && result.snapshot)
      context.queryClient.setQueryData(unitsKey(result.session.user.id), result.snapshot.imperial)
    return result
  },
  staleTime: Infinity,
  headers: () => ({ 'Cache-Control': 'private, no-store', 'Referrer-Policy': 'no-referrer' }),
  head: () => ({
    meta: [
      { charSet: 'utf-8' },
      { name: 'viewport', content: 'width=device-width, initial-scale=1' },
      { title: 'RabbitTree' },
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
  if (!session.user || !snapshot) return <SignIn configured={session.configured} />
  return (
    <Register key={session.user.id} user={session.user} snapshot={snapshot}>
      <Outlet />
    </Register>
  )
}

function SignIn({ configured }: { configured: boolean }) {
  const href = useLocation({ select: (location) => location.href })
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-8 px-6 text-center">
      <h1 className="flex items-center gap-3 text-3xl font-semibold tracking-tight">
        <img src="/rabbit.svg" width="40" height="40" alt="" />
        RabbitTree
      </h1>
      {configured ? (
        <a className="btn" href={loginHref(href)}>
          Sign in with Google
        </a>
      ) : (
        <p role="alert">Google sign-in is unavailable. Please try again later.</p>
      )}
      <a
        href="https://github.com/eoinest/rabbitry"
        className="text-xs text-neutral-500 hover:underline"
      >
        Free and open source
      </a>
    </main>
  )
}
