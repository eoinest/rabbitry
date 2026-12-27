import { createContext, useState } from 'react'
import { createFileRoute, Link, Outlet } from '@tanstack/react-router'
import type { PedigreeContact } from '@rabbitry/core/model'
import { Frame } from '../Screen'

export const Route = createFileRoute('/settings')({
  component: SettingsPage,
})

// Keep unsaved contact edits while switching between settings pages.
export const ContactDraft = createContext<{
  draft: PedigreeContact | undefined
  setDraft: (draft: PedigreeContact | undefined) => void
} | null>(null)

const sections = [
  { to: '/settings', label: 'General' },
  { to: '/settings/appearance', label: 'Appearance' },
] as const

function SettingsPage() {
  const [draft, setDraft] = useState<PedigreeContact>()
  return (
    <Frame>
      <div className="mx-auto max-w-xl">
        <h1 className="mb-3 text-2xl font-semibold tracking-tight">Settings</h1>
        <nav aria-label="Settings" className="mb-6 flex gap-6 border-b border-neutral-200 sm:mb-8">
          {sections.map(({ to, label }) => (
            <Link
              key={to}
              to={to}
              activeOptions={{ exact: true }}
              className="-mb-px flex min-h-11 items-center border-b-2 text-sm font-medium"
              activeProps={{ className: 'border-neutral-900 text-neutral-900' }}
              inactiveProps={{
                className: 'border-transparent text-neutral-500 hover:text-neutral-900',
              }}
            >
              {label}
            </Link>
          ))}
        </nav>
        <ContactDraft value={{ draft, setDraft }}>
          <Outlet />
        </ContactDraft>
      </div>
    </Frame>
  )
}
