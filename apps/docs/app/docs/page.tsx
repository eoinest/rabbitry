import { ChevronRight } from 'lucide-react'
import Link from 'next/link'
import { source } from '../../source'

export default function Guides() {
  return (
    <>
      <h1 className="mb-5 text-2xl font-semibold tracking-tight">Guides</h1>
      <nav aria-label="Guides">
        {source.pageTree.children.map((item) => {
          if (item.type === 'separator')
            return (
              <h2
                key={item.$id}
                className="mt-6 mb-1 text-xs font-medium tracking-wide text-neutral-500"
              >
                {item.name}
              </h2>
            )
          if (item.type !== 'page') return null
          return (
            <Link
              key={item.url}
              href={item.url}
              className="-mx-3 flex min-h-12 items-center gap-3 rounded-lg px-3 py-2 font-medium hover:bg-neutral-50 [&>svg:first-child]:size-5 [&>svg:first-child]:stroke-[1.7] [&>svg:first-child]:text-neutral-600 [&>svg]:shrink-0"
            >
              {item.icon}
              {item.name}
              <ChevronRight size={17} className="ml-auto text-neutral-400" />
            </Link>
          )
        })}
      </nav>
    </>
  )
}
