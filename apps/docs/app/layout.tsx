import { FullSearchTrigger, SearchTrigger } from 'fumadocs-ui/layouts/shared/slots/search-trigger'
import Link from 'next/link'
import type { ReactNode } from 'react'
import { Providers } from './search'
import './styles.css'

export const metadata = {
  title: { default: 'RabbitTree Docs', template: '%s · RabbitTree Docs' },
  icons: { icon: '/docs/rabbit.svg' },
}

export default function Layout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body className="bg-white text-neutral-900 antialiased">
        <Providers>
          <header className="border-b border-neutral-100">
            <div className="mx-auto flex h-14 max-w-5xl items-center gap-2 px-4 max-[340px]:px-2 sm:h-16 sm:gap-5 sm:px-6">
              <Link
                href="/docs"
                className="flex items-center gap-2 text-lg font-semibold tracking-tight"
              >
                <img src="/docs/rabbit.svg" width="27" height="27" alt="" />
                RabbitTree
                <span className="font-normal text-neutral-500 max-[380px]:hidden">Docs</span>
              </Link>
              <FullSearchTrigger className="ml-auto h-10 w-52 rounded-full border-0 bg-neutral-50 px-4 max-sm:hidden" />
              <SearchTrigger className="ml-auto size-11 sm:hidden" />
              <a
                href="/"
                className="inline-flex h-11 shrink-0 items-center rounded-full bg-neutral-900 px-4 text-sm font-medium text-white hover:bg-neutral-700 sm:h-10"
              >
                Open app
              </a>
            </div>
          </header>
          <main className="mx-auto max-w-2xl px-5 py-6 sm:px-6 sm:py-12">{children}</main>
        </Providers>
      </body>
    </html>
  )
}
