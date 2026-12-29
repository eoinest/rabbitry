import { Images } from '../Images'
import { use } from 'react'
import { useMutation } from '@tanstack/react-query'
import { createFileRoute, useHydrated, useRouter } from '@tanstack/react-router'
import { useServerFn } from '@tanstack/react-start'
import { Plus } from 'lucide-react'
import { saveContact } from '../herd.functions'
import { useRegister } from '../Register'
import { ContactDraft } from './settings'

export const Route = createFileRoute('/settings/')({
  component: GeneralPage,
})

const control = 'mt-1.5 block w-full rounded-md bg-neutral-50 px-3 py-2.5 font-normal'
const section = 'grid gap-4 text-sm font-medium'

function GeneralPage() {
  const { user, contact } = useRegister()
  const hydrated = useHydrated()
  const router = useRouter()
  const persist = useServerFn(saveContact)
  const { draft, setDraft } = use(ContactDraft)!
  const fields = draft ?? contact
  const { additionalAddresses } = fields
  const save = useMutation({
    networkMode: 'always',
    mutationFn: async (details: typeof contact) => {
      const result = await persist({ data: { userId: user.id, ...details } })
      if (result.status === 401) await router.invalidate({ sync: true })
      if (result.error) throw new Error(result.error)
      await router.invalidate({ sync: true })
    },
    onSuccess: () => setDraft(undefined),
  })

  function edit(changes: Partial<typeof contact>) {
    save.reset()
    setDraft({ ...fields, ...changes })
  }

  function selectAddress(index: number) {
    const addresses = [...additionalAddresses]
    const address = addresses[index]
    if (fields.address.trim()) addresses[index] = fields.address
    else addresses.splice(index, 1)
    edit({ address, additionalAddresses: addresses })
  }

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault()
        if (draft && !save.isPending) save.mutate(draft)
      }}
    >
      <fieldset disabled={!hydrated || save.isPending}>
        <fieldset className={section}>
          <legend className="mb-4 text-base font-semibold">Farm</legend>
          <Images />
          <label>
            Farm name
            <input
              className={control}
              autoComplete="section-farm organization"
              maxLength={120}
              value={fields.farmName}
              onChange={(event) => edit({ farmName: event.target.value })}
            />
          </label>
          <label>
            Farm address
            <textarea
              className={control}
              autoComplete="section-farm street-address"
              rows={3}
              maxLength={240}
              value={fields.farmAddress}
              onChange={(event) => edit({ farmAddress: event.target.value })}
            />
          </label>
          <p className="-mt-2 font-normal text-neutral-600">
            Horizontal tree PDFs use these details when a rabbit has no breeder details.
          </p>
        </fieldset>
        <hr className="my-6 border-neutral-200" />
        <fieldset className={section}>
          <legend className="mb-4 text-base font-semibold">Personal</legend>
          <div className="grid gap-4 sm:grid-cols-2">
            <label>
              Name
              <input
                className={control}
                autoComplete="section-personal name"
                maxLength={120}
                value={fields.name}
                onChange={(event) => edit({ name: event.target.value })}
              />
            </label>
            <label>
              Phone number
              <input
                className={control}
                type="tel"
                autoComplete="section-personal tel"
                maxLength={40}
                value={fields.phone}
                onChange={(event) => edit({ phone: event.target.value })}
              />
            </label>
          </div>
          <label>
            Personal address
            <textarea
              className={control}
              autoComplete="section-personal street-address"
              rows={3}
              maxLength={240}
              value={fields.address}
              onChange={(event) => edit({ address: event.target.value })}
            />
          </label>
          <p className="-mt-2 font-normal text-neutral-600">
            Your name, phone number, and this address print below the signature. Leave any field
            blank to omit it.
          </p>
          {additionalAddresses.map((address, index) => (
            <div key={index}>
              <label>
                Additional address {index + 1}
                <textarea
                  className={control}
                  rows={3}
                  maxLength={240}
                  value={address}
                  onChange={(event) =>
                    edit({
                      additionalAddresses: additionalAddresses.with(index, event.target.value),
                    })
                  }
                />
              </label>
              <div className="flex justify-between">
                <button
                  type="button"
                  className="soft -ml-3"
                  disabled={!address.trim()}
                  onClick={() => selectAddress(index)}
                >
                  Use on pedigree
                </button>
                <button
                  type="button"
                  className="soft -mr-3"
                  onClick={() =>
                    edit({ additionalAddresses: additionalAddresses.filter((_, i) => i !== index) })
                  }
                >
                  Remove
                </button>
              </div>
            </div>
          ))}
          <button
            type="button"
            className="soft -ml-3 justify-self-start"
            onClick={() => edit({ additionalAddresses: [...additionalAddresses, ''] })}
          >
            <Plus size={16} /> Add another address
          </button>
        </fieldset>
        <div className="mt-5 flex items-center gap-3">
          <button className="btn" disabled={!draft}>
            {save.isPending ? 'Saving…' : 'Save contact details'}
          </button>
          {save.isSuccess && (
            <span role="status" className="text-sm text-neutral-600">
              Contact details saved
            </span>
          )}
        </div>
        {save.isError && (
          <p role="alert" className="mt-3 text-sm text-red-700">
            {save.error.message || 'Could not save your contact details. Try again.'}
          </p>
        )}
      </fieldset>
    </form>
  )
}
