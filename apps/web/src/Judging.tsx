import { Link } from '@tanstack/react-router'
import { ChevronDown } from 'lucide-react'
import { formatDate, POINT_KEYS, type Points } from '@pedigree/iagarb'
import { judgingFields, judgingKeys, type Animal } from '@rabbitry/core/model'
import { rabbitTarget } from './paths'
import { useRegister } from './Register'

export const pointLabels: Record<keyof Points, string> = {
  w: 'Weight',
  b: 'Body type',
  d: 'Wool density',
  e: 'Evenness',
  t: 'Texture',
  f: 'Furnishings',
  c: 'Condition',
  total: 'Total',
}

export function Judging({ rabbit }: { rabbit: Animal }) {
  const { user } = useRegister()
  const { judging = {}, points, gwAw } = rabbit
  const scores = [
    ...POINT_KEYS.map((key) => ({ label: pointLabels[key], value: points[key] })),
    { label: 'GW/AW', value: gwAw },
  ].filter(({ value }) => value)
  const fields = judgingKeys.filter((key) => judging[key])
  return (
    <details aria-label="Judging" className="group border-b border-neutral-100 text-sm">
      <summary className="flex min-h-14 list-none items-center gap-3 font-medium [&::-webkit-details-marker]:hidden">
        Judging
        <span className="ml-auto font-normal text-neutral-500 group-open:hidden">
          {formatDate(judging.evaluationDate ?? '')}
        </span>
        <ChevronDown
          size={17}
          className="text-neutral-500 group-open:ml-auto group-open:rotate-180"
        />
      </summary>
      {fields.length > 0 && (
        <dl className="mb-5 grid grid-cols-2 gap-x-6 gap-y-4">
          {fields.map((key) => {
            const value = judging[key] ?? ''
            return (
              <div key={key} className={key === 'comments' ? 'col-span-full' : ''}>
                <dt className="caption mb-1">{judgingFields[key]}</dt>
                <dd className="whitespace-pre-wrap max-sm:text-base">
                  {key === 'evaluationDate' || key === 'shearingDate' ? formatDate(value) : value}
                </dd>
              </div>
            )
          })}
        </dl>
      )}
      {scores.length > 0 && (
        <dl
          aria-label="IAGARB points"
          className="mb-4 grid grid-cols-2 gap-x-6 gap-y-4 sm:grid-cols-4"
        >
          {scores.map(({ label, value }) => (
            <div key={label}>
              <dt className="caption mb-1">{label}</dt>
              <dd className="max-sm:text-base">{value}</dd>
            </div>
          ))}
        </dl>
      )}
      <Link
        className="link mb-3 inline-flex items-center"
        {...rabbitTarget(user.id, rabbit.id, 'edit')}
        state
        search
        hash="judging"
      >
        {fields.length || scores.length ? 'Edit judging details' : 'Add judging details'}
      </Link>
    </details>
  )
}
