import { useId, useMemo, useRef, useState } from 'react'
import { Check, ChevronDown } from 'lucide-react'
import { archived, label, type Animal } from '@rabbitry/core/model'

type Props = {
  role: 'Sire' | 'Dam'
  rabbits: Animal[]
  id: string
  name: string
  onChange: (id: string, name: string) => void
}

// Datalist values must stay distinct even for rabbits sharing a name and tattoo.
export function rabbitDescriptions(rabbits: Animal[]) {
  const used = new Map<string, number>()
  return new Map(
    rabbits.map((rabbit) => {
      const base = [rabbit.name, rabbit.tattoo].filter(Boolean).join(' · ') || label(rabbit)
      let text = base
      if (used.has(text))
        text = [base, rabbit.dob, rabbit.color, rabbit.breed].filter(Boolean).join(' · ')
      const detail = text
      let suffix = used.get(detail) ?? 1
      while (used.has(text)) text = detail + ' (' + ++suffix + ')'
      used.set(detail, suffix)
      used.set(text, used.get(text) ?? 1)
      return [rabbit.id, text]
    }),
  )
}

function reveal(element: HTMLElement | null) {
  element?.scrollIntoView({ block: 'nearest' })
}

export function ParentPicker({ role, rabbits, id, name, onChange }: Props) {
  const list = useId()
  const input = useRef<HTMLInputElement>(null)
  const [menu, setMenu] = useState<'all' | 'filtered' | null>(null)
  const [active, setActive] = useState(-1)
  const sorted = useMemo(
    () => [...rabbits].sort((a, b) => label(a).localeCompare(label(b), 'en')),
    [rabbits],
  )
  const descriptions = useMemo(() => rabbitDescriptions(rabbits), [rabbits])
  const query = menu === 'filtered' ? name.trim().toLowerCase() : ''
  const matches = query
    ? sorted.filter((r) => descriptions.get(r.id)!.toLowerCase().includes(query))
    : sorted
  const expanded = menu !== null && matches.length > 0

  function close() {
    setMenu(null)
    setActive(-1)
  }

  function choose(rabbit: Animal) {
    onChange(rabbit.id, '')
    close()
  }

  return (
    <div className="relative col-span-2 min-w-0">
      <label>
        <span className="mb-1.5 block text-[11px] font-medium tracking-wide text-neutral-600 uppercase">
          {role}
        </span>
        <input
          ref={input}
          role="combobox"
          aria-autocomplete="list"
          aria-expanded={expanded}
          aria-controls={expanded ? list : undefined}
          aria-activedescendant={matches[active] ? list + '-' + active : undefined}
          autoComplete="off"
          placeholder={rabbits.length ? 'Search or type a name' : 'Type a name'}
          className="h-11 w-full min-w-0 rounded-md bg-neutral-50 pr-11 pl-3 text-base outline-none placeholder:text-neutral-400 focus:ring-2 focus:ring-neutral-700 sm:h-10 sm:text-sm"
          value={id ? (descriptions.get(id) ?? 'Unlinked rabbit') : name}
          onFocus={(event) => {
            event.currentTarget.select()
            setMenu('all')
          }}
          onClick={() => setMenu(menu ?? 'all')}
          onBlur={close}
          onChange={(event) => {
            // Only choosing an option creates a link, even for an exact name match.
            onChange('', event.target.value)
            setMenu('filtered')
            setActive(-1)
          }}
          onKeyDown={(event) => {
            if (event.nativeEvent.isComposing) return
            if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
              event.preventDefault()
              if (!rabbits.length) return
              if (!expanded) setMenu('all')
              const last = (expanded ? matches : sorted).length - 1
              if (event.key === 'ArrowDown') setActive(active === last ? 0 : active + 1)
              else setActive(active <= 0 ? last : active - 1)
            } else if (menu && (event.key === 'Escape' || event.key === 'Enter')) {
              event.preventDefault()
              const rabbit = matches[active]
              if (event.key === 'Enter' && rabbit) choose(rabbit)
              else close()
            }
          }}
        />
      </label>
      {!id && name && (
        <span role="status" className="absolute top-0 right-0 text-xs text-neutral-500">
          Text only
        </span>
      )}
      {rabbits.length > 0 && (
        <button
          type="button"
          tabIndex={-1}
          aria-label={`Show ${role.toLowerCase()} suggestions`}
          aria-expanded={expanded}
          className="absolute right-0 bottom-0 grid size-11 place-items-center text-neutral-500 hover:text-black sm:size-10"
          onMouseDown={(event) => event.preventDefault()}
          onClick={() => {
            input.current?.focus()
            if (expanded) close()
            else setMenu('all')
          }}
        >
          <ChevronDown size={16} className={expanded ? 'rotate-180' : ''} />
        </button>
      )}
      {expanded && (
        <ul
          ref={reveal}
          id={list}
          role="listbox"
          aria-label={role + ' suggestions'}
          className="absolute inset-x-0 top-full z-1 mt-1 max-h-[min(14rem,40dvh)] overflow-y-auto overscroll-contain rounded-lg border border-neutral-200 bg-white p-1 shadow-lg"
          onMouseDown={(event) => event.preventDefault()}
        >
          {matches.map((rabbit, index) => (
            <li
              key={rabbit.id}
              id={list + '-' + index}
              ref={index === active ? reveal : undefined}
              role="option"
              aria-selected={id === rabbit.id}
              className={`flex min-h-11 cursor-pointer items-center justify-between gap-2 rounded-md px-2 py-2 text-sm wrap-anywhere ${index === active ? 'bg-neutral-100' : 'hover:bg-neutral-50'}`}
              onClick={() => choose(rabbit)}
            >
              <div>
                <div className="font-medium">{descriptions.get(rabbit.id)}</div>
                {archived(rabbit) && <div className="text-xs text-neutral-500">Archived</div>}
              </div>
              {id === rabbit.id && <Check size={16} className="shrink-0" />}
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
