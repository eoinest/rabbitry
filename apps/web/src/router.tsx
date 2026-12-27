import { createRouter } from '@tanstack/react-router'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { routeTree } from './routeTree.gen'

export function getRouter() {
  const queryClient = new QueryClient()
  return createRouter({
    routeTree,
    context: { queryClient },
    Wrap: ({ children }) => (
      <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
    ),
    scrollRestoration: true,
    getScrollRestorationKey: (location) => location.href,
    defaultErrorComponent: () => (
      <main role="alert" className="p-10 text-center">
        Could not load your records.{' '}
        <a className="link" href="">
          Try again
        </a>
      </main>
    ),
    defaultNotFoundComponent: () => (
      <main className="p-10 text-center">
        Page not found.{' '}
        <a className="link" href="/">
          RabbitTree home
        </a>
      </main>
    ),
  })
}

declare module '@tanstack/react-router' {
  interface Register {
    router: ReturnType<typeof getRouter>
  }
}
