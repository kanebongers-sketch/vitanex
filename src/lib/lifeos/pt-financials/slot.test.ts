import { describe, expect, test } from 'vitest'
import { inAfgeslotenMaand, raaktAfgesloten } from './slot'

describe('afgesloten maanden', () => {
  test('een dag in een afgesloten maand', () => {
    expect(inAfgeslotenMaand('2027-01-15', ['2027-01'])).toBe(true)
    expect(inAfgeslotenMaand('2027-02-01', ['2027-01'])).toBe(false)
  })
  test('een tarief vanaf een datum raakt elke afgesloten maand vanaf die datum', () => {
    expect(raaktAfgesloten('2026-12-01', ['2026-11', '2027-01'])).toBe('2027-01')
    expect(raaktAfgesloten('2027-02-01', ['2026-11', '2027-01'])).toBeNull()
    expect(raaktAfgesloten('2027-01-20', ['2027-01'])).toBe('2027-01')
  })
})
