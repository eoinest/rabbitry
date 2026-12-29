import type { ImperialUnits } from '@rabbitry/core/model'

const gramsPerUnit = { g: 1, lb: 453.59237, oz: 453.59237 / 16 }
export type WeightUnit = keyof typeof gramsPerUnit

export function weightUnits(imperial: ImperialUnits) {
  return {
    bodyUnit: imperial.body ? 'lb' : 'g',
    woolUnit: imperial.wool ? 'oz' : 'g',
  } as const
}

export function displayWeight(grams: string, unit: WeightUnit) {
  if (unit === 'g' || !grams.trim() || !Number.isFinite(Number(grams))) return grams
  const value = Number(grams) / gramsPerUnit[unit]
  return String(
    Number(value !== 0 && Math.abs(value) < 0.01 ? value.toPrecision(2) : value.toFixed(2)),
  )
}

export function toGrams(value: string, unit: WeightUnit) {
  if (unit === 'g' || !value) return value
  return String(Number((Number(value) * gramsPerUnit[unit]).toPrecision(12)))
}
