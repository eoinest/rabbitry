import { DocsBody, DocsTitle } from 'fumadocs-ui/layouts/docs/page'
import components from 'fumadocs-ui/mdx'
import { ArrowLeft } from 'lucide-react'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { source } from '../../../source'

export const dynamicParams = false

export function generateStaticParams() {
  return source.generateParams()
}

type Props = { params: Promise<{ slug: string[] }> }

export async function generateMetadata({ params }: Props) {
  const page = source.getPage((await params).slug)
  return { title: page?.data.title }
}

export default async function Guide({ params }: Props) {
  const page = source.getPage((await params).slug)
  if (!page) notFound()
  const Content = page.data.body
  return (
    <article>
      <Link
        href="/docs"
        className="-ml-3 mb-4 inline-flex h-11 items-center gap-2 rounded-full px-3 text-sm font-medium text-neutral-600 hover:bg-neutral-100"
      >
        <ArrowLeft size={16} /> All guides
      </Link>
      <DocsTitle className="mb-6 text-2xl tracking-tight">{page.data.title}</DocsTitle>
      <DocsBody>
        <Content components={components} />
      </DocsBody>
    </article>
  )
}
