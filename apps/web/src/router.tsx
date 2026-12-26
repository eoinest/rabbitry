import { createRouter } from '@tanstack/react-router'
import { routeTree } from './routeTree.gen'

export function getRouter() {
  return createRouter({
    routeTree,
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
          Rabbitry home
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
