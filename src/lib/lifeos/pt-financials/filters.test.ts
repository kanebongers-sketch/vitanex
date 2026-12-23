import { describe, expect, test } from 'vitest'
import { filterZoek, leesFilters } from './filters'

const GELDIG = { vestigingen: ['v1'], pts: ['p1'], categorieen: ['c1'] }

describe('filters', () => {
  test('standaard: deze maand, alles, exclusief btw, nettowinst', () => {
    const f = leesFilters({}, '2027-01-13', GELDIG)
    expect(f).toMatchObject({ vestiging: null, pt: null, categorie: null, btw: 'excl', winst: 'netto' })
    expect(f.periode.van).toBe('2027-01-01')
  })

  test('onbekende waarden vallen terug op alles', () => {
    expect(leesFilters({ vestiging: 'nep', pt: 'p1' }, '2027-01-13', GELDIG)).toMatchObject({ vestiging: null, pt: 'p1' })
  })

  test('heen en terug via de zoekstring', () => {
    const f = leesFilters({ periode: 'kwartaal', jaar: '2026', kwartaal: '4', vestiging: 'v1', btw: 'incl', winst: 'bruto' }, '2027-01-13', GELDIG)
    const terug = leesFilters(Object.fromEntries(new URLSearchParams(filterZoek(f))), '2027-01-13', GELDIG)
    expect(terug).toEqual(f)
  })
})
