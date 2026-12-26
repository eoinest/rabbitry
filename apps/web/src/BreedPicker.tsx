import { useState } from 'react'

const breeds = ['German', 'Giant', 'French', 'English', 'Satin', 'New Zealand']
const control =
  'h-11 sm:h-10 w-full min-w-0 rounded-md bg-neutral-50 px-3 text-base outline-none placeholder:text-neutral-400 focus:ring-2 focus:ring-neutral-700 sm:text-sm'

type Props = { value: string; onChange: (breed: string) => void }

export function BreedPicker({ value, onChange }: Props) {
  // Imported labels are display aliases. Only a deliberate selection changes the stored value.
  const name = value.trim().toLowerCase()
  const preset = breeds.find((breed) => {
    const short = breed.toLowerCase()
    return name === short || (breed !== 'New Zealand' && name === short + ' angora')
  })
  // Typing "German Hybrid" must not hide the input at "German".
  const [custom, setCustom] = useState(() => Boolean(value && !preset))

  return (
    <div className="col-span-2 min-w-0">
      <label>
        <span className="mb-1.5 block text-[11px] font-medium tracking-wide text-neutral-600 uppercase">
          Breed
        </span>
        <select
          className={control}
          value={custom ? 'Custom' : (preset ?? '')}
          onChange={(event) => {
            const next = event.target.value
            setCustom(next === 'Custom')
            onChange(next === 'Custom' ? '' : next)
          }}
        >
          <option value="" />
          {breeds.map((breed) => (
            <option key={breed}>{breed}</option>
          ))}
          <option>Custom</option>
        </select>
      </label>
      {custom && (
        <input
          aria-label="Custom breed"
          className={control + ' mt-2'}
          placeholder="Breed name"
          value={value}
          onChange={(event) => onChange(event.target.value)}
        />
      )}
    </div>
  )
}
