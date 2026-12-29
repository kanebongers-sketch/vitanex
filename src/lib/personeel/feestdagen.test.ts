import { describe, expect, it } from 'vitest'
import { feestdagOp, feestdagen, komendeFeestdagen, pasen } from './feestdagen'

describe('pasen', () => {
  it('klopt voor bekende jaren', () => {
    expect(pasen(2024)).toBe('2024-03-31')
    expect(pasen(2025)).toBe('2025-04-20')
    expect(pasen(2026)).toBe('2026-04-05')
    expect(pasen(2027)).toBe('2027-03-28')
    expect(pasen(2028)).toBe('2028-04-16')
  })
})

describe('feestdagen', () => {
  it('rekent de dagen rond Pasen goed uit (2027)', () => {
    const f = new Map(feestdagen(2027).map((x) => [x.naam, x.datum]))
    expect(f.get('Goede Vrijdag')).toBe('2027-03-26')
    expect(f.get('Tweede Paasdag')).toBe('2027-03-29')
    expect(f.get('Hemelvaartsdag')).toBe('2027-05-06')
    expect(f.get('Tweede Pinksterdag')).toBe('2027-05-17')
    expect(f.get('Koningsdag')).toBe('2027-04-27')
  })
  it('schuift Koningsdag naar 26 april als 27 april een zondag is', () => {
    expect(new Map(feestdagen(2025).map((x) => [x.naam, x.datum])).get('Koningsdag')).toBe('2025-04-26')
  })
  it('zoekt op datum en kijkt over de jaargrens', () => {
    expect(feestdagOp('2027-01-01')).toBe('Nieuwjaarsdag')
    expect(feestdagOp('2027-01-02')).toBeNull()
    expect(komendeFeestdagen('2026-12-29', 2).map((x) => x.naam)).toEqual(['Oudejaarsdag', 'Nieuwjaarsdag'])
  })
})
