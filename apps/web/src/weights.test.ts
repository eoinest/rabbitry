import { describe, expect, it } from 'vitest'
import { displayWeight, toGrams } from './weights'

describe('weight conversions', () => {
  it('uses decimal pounds and ounces with two decimal places for display', () => {
    expect(displayWeight('453.59237', 'lb')).toBe('1')
    expect(displayWeight('453.59237', 'oz')).toBe('16')
    expect(displayWeight('3500', 'lb')).toBe('7.72')
    expect(displayWeight('0.1', 'oz')).toBe('0.0035')
    expect(toGrams('1.5', 'lb')).toBe('680.388555')
    expect(toGrams('0.5', 'oz')).toBe('14.1747615625')
  })

  it('keeps empty fields distinct from zero and preserves metric text', () => {
    for (const unit of ['g', 'oz', 'lb'] as const) {
      expect(displayWeight('', unit)).toBe('')
      expect(toGrams('', unit)).toBe('')
      expect(displayWeight('0', unit)).toBe('0')
      expect(toGrams('0', unit)).toBe('0')
    }
    expect(displayWeight('123.450', 'g')).toBe('123.450')
    expect(toGrams('123.450', 'g')).toBe('123.450')
  })
})
