import { useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { createFileRoute, useHydrated, useRouter } from '@tanstack/react-router'
import { useServerFn } from '@tanstack/react-start'
import { saveUnits } from '../herd.functions'
import { unitsKey, useRegister } from '../Register'
import { Frame } from '../Screen'

export const Route = createFileRoute('/settings')({
  component: SettingsPage,
})

const choices = [
  { name: 'Metric', imperial: false, description: 'Grams (g) for rabbits and wool' },
  {
    name: 'Imperial',
    imperial: true,
    description: 'Pounds (lb) for rabbits, ounces (oz) for wool',
  },
]

function SettingsPage() {
  const { user, imperial } = useRegister()
  const hydrated = useHydrated()
  const router = useRouter()
  const client = useQueryClient()
  const persist = useServerFn(saveUnits)
  const [pending, setPending] = useState<boolean>()
  const save = useMutation({
    networkMode: 'always',
    onSettled: () => setPending(undefined),
    mutationFn: async (next: boolean) => {
      const result = await persist({ data: { userId: user.id, imperial: next } })
      if (result.status === 401) await router.invalidate({ sync: true })
      if (result.imperial === undefined) throw new Error(result.error)
      return result.imperial
    },
    onSuccess: async (saved) => {
      client.setQueryData(unitsKey(user.id), saved)
      // The mutation returned the saved preference. No need to download the herd again.
      await router.invalidate({ filter: (match) => match.routeId === Route.id, sync: true })
    },
  })
  const selected = pending ?? imperial

  return (
    <Frame>
      <div className="mx-auto max-w-xl">
        <h1 className="mb-6 text-2xl font-semibold tracking-tight sm:mb-8">Settings</h1>
        <fieldset disabled={!hydrated} aria-busy={save.isPending}>
          <legend className="mb-3 font-medium">Measurement units</legend>
          <div className="divide-y divide-neutral-100 overflow-hidden rounded-xl border border-neutral-200">
            {choices.map((choice) => (
              <label
                key={choice.name}
                className="flex cursor-pointer items-center gap-4 p-4 hover:bg-neutral-50 has-focus-visible:ring-2 has-focus-visible:ring-inset"
              >
                <span className="flex-1">
                  <span className="font-medium sm:text-sm">{choice.name}</span>
                  <span className="mt-1 block text-sm text-neutral-500">{choice.description}</span>
                </span>
                <input
                  type="radio"
                  name="units"
                  className="size-5 shrink-0 accent-neutral-900"
                  checked={selected === choice.imperial}
                  onChange={() => {
                    if (pending !== undefined || choice.imperial === imperial) return
                    setPending(choice.imperial)
                    save.mutate(choice.imperial)
                  }}
                />
              </label>
            ))}
          </div>
        </fieldset>
        {save.isError && (
          <p role="alert" className="mt-3 text-sm text-red-700">
            Could not save your units. Reload the page and try again.
          </p>
        )}
        <p role="status" className="mt-3 text-sm text-neutral-500">
          {save.isPending ? 'Saving…' : save.isSuccess ? 'Saved' : ''}
        </p>
      </div>
    </Frame>
  )
}
