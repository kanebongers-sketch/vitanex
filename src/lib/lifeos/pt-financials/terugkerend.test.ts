import { describe, expect, it } from 'vitest'
import { leesTerugkerend, slotVanWijziging } from './terugkerend-opslag'

const post = { excl: 5000, btw: 1050, start: '2026-01-01', eind: null, actief: true, soort: 'algemeen' as const, vestigingId: null, categorieId: null, frequentie: 'maand' as const }

describe('slotVanWijziging', () => {
  it('een nieuw bedrag mag niet als een afgesloten maand al meetelde', () => {
    expect(slotVanWijziging(post, { ...post, excl: 6000 }, ['2026-03'])).toBe('2026-03')
  })
  it('stoppen na de afgesloten maand mag, ervoor niet', () => {
    expect(slotVanWijziging(post, { ...post, eind: '2026-04-30' }, ['2026-03'])).toBeNull()
    expect(slotVanWijziging(post, { ...post, eind: '2026-02-28' }, ['2026-03'])).toBe('2026-03')
  })
  it('op inactief zetten raakt de afgesloten maanden', () => {
    expect(slotVanWijziging(post, { ...post, actief: false }, ['2026-03'])).toBe('2026-03')
    expect(slotVanWijziging(post, { ...post, actief: false }, [])).toBeNull()
  })
  it('een post die pas na de afgesloten maand start, mag vrij veranderen', () => {
    expect(slotVanWijziging({ ...post, start: '2026-05-01' }, { ...post, start: '2026-06-01', excl: 1 }, ['2026-03'])).toBeNull()
  })
})

describe('leesTerugkerend', () => {
  it('controleert de invoer', () => {
    expect(leesTerugkerend({ ...post, omschrijving: 'Software', vestigingId: null }).ok).toBe(true)
    expect(leesTerugkerend({ ...post, omschrijving: '' }).ok).toBe(false)
    expect(leesTerugkerend({ ...post, omschrijving: 'x', eind: '2025-01-01' }).ok).toBe(false)
    expect(leesTerugkerend({ ...post, omschrijving: 'x', soort: 'vestiging' }).ok).toBe(false)
  })
})
