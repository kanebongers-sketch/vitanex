import { describe, expect, it } from 'vitest'
import { loonGeldtVanaf } from './loon-opslag'

describe('loon per PT', () => {
  it('geldt voor alle open maanden, na de laatste afgesloten maand', () => {
    expect(loonGeldtVanaf([])).toBe('2000-01-01')
    expect(loonGeldtVanaf(['2026-10', '2026-11'])).toBe('2026-12-01')
    expect(loonGeldtVanaf(['2026-12'])).toBe('2027-01-01')
  })
})
