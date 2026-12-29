import { useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { createFileRoute, useHydrated, useRouter } from '@tanstack/react-router'
import { useServerFn } from '@tanstack/react-start'
import type { ImperialUnits } from '@rabbitry/core/model'
import { saveUnits } from '../herd.functions'
import { unitsKey, useRegister } from '../Register'

export const Route = createFileRoute('/settings/appearance')({
  component: AppearancePage,
})

function useUnitPreference(measurement: keyof ImperialUnits) {
  const { user, imperial } = useRegister()
  const router = useRouter()
  const client = useQueryClient()
  const persist = useServerFn(saveUnits)
  const [pending, setPending] = useState<boolean>()
  const save = useMutation({
    networkMode: 'always',
    onSettled: () => setPending(undefined),
    mutationFn: async (next: boolean) => {
      const result = await persist({ data: { userId: user.id, measurement, imperial: next } })
      if (result.status === 401) await router.invalidate({ sync: true })
      if (result.imperial === undefined) throw new Error(result.error)
      return result.imperial
    },
    onSuccess: async (saved) => {
      client.setQueryData<ImperialUnits>(unitsKey(user.id), (current = imperial) => ({
        ...current,
        [measurement]: saved,
      }))
      await router.invalidate({ filter: (match) => match.routeId === Route.id, sync: true })
    },
  })
  return {
    measurement,
    selected: pending ?? imperial[measurement],
    status: save.status,
    choose(next: boolean) {
      if (pending !== undefined || next === imperial[measurement]) return
      setPending(next)
      save.mutate(next)
    },
  }
}

function AppearancePage() {
  const hydrated = useHydrated()
  const rows = [
    { ...useUnitPreference('body'), label: 'Body weight', unit: 'lb' },
    { ...useUnitPreference('wool'), label: 'Wool weight', unit: 'oz' },
  ]
  const saving = rows.some(({ status }) => status === 'pending')
  const saved =
    rows.some(({ status }) => status === 'success') &&
    !rows.some(({ status }) => status === 'error')

  return (
    <fieldset disabled={!hydrated}>
      <legend className="mb-3 w-full">
        <span className="flex items-center justify-between">
          <span className="font-semibold">Measurement units</span>
          <span role="status" className="text-sm text-neutral-500">
            {saving ? 'Saving…' : saved ? 'Saved' : ''}
          </span>
        </span>
      </legend>
      <div className="divide-y divide-neutral-200 rounded-xl border border-neutral-200">
        {rows.map(({ measurement, label, unit, selected, status, choose }) => (
          <div key={measurement} className="p-4">
            <div
              role="radiogroup"
              aria-labelledby={measurement}
              aria-busy={status === 'pending'}
              className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between"
            >
              <span id={measurement} className="text-sm font-medium">
                {label}
              </span>
              <div className="grid grid-cols-2 gap-1 rounded-full bg-neutral-100 p-1 sm:w-72">
                {[false, true].map((imperial) => (
                  <label
                    key={String(imperial)}
                    className="relative flex min-h-11 items-center justify-center rounded-full text-sm font-medium text-neutral-600 transition-colors hover:text-neutral-950 has-checked:bg-neutral-900 has-checked:text-white has-focus-visible:outline-2 has-focus-visible:outline-offset-2 sm:min-h-10"
                  >
                    <input
                      type="radio"
                      name={measurement}
                      className="absolute inset-0 size-full cursor-pointer opacity-0"
                      checked={selected === imperial}
                      onChange={() => choose(imperial)}
                    />
                    {imperial ? `Imperial (${unit})` : 'Metric (g)'}
                  </label>
                ))}
              </div>
            </div>
            {status === 'error' && (
              <p role="alert" className="mt-2 text-sm text-red-700">
                Could not save this unit. Try again.
              </p>
            )}
          </div>
        ))}
      </div>
    </fieldset>
  )
}
