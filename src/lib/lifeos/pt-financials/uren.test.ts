import { describe, expect, it } from 'vitest'
import type { Tarief } from './personeel'
import { kostenVanUren, kwartaalVan, leesUren, maandenVan, standaardKwartaal, vestigingUitKlanten } from './uren'

const tarief: Tarief = { geldigVanaf: '2026-01-01', uurloon: 1500, bonusPerUur: 1000, lastenBp: 0, extraPerMaand: 0 }

describe('kwartaaluren', () => {
  it('kwartalen en maanden', () => {
    expect(maandenVan('2026-Q4')).toEqual(['2026-10', '2026-11', '2026-12'])
    expect(kwartaalVan('2026-02-28')).toBe('2026-Q1')
    expect(standaardKwartaal('2026-12-23')).toBe('2026-Q4')
    expect(standaardKwartaal('2027-01-05')).toBe('2026-Q4')
    expect(standaardKwartaal('2027-05-05')).toBe('2027-Q1')
  })
  it('130 uur binnen en 160 buiten: bonus over alles, uurloon alleen buiten, verdeeld over drie maanden', () => {
    const k = kostenVanUren({ persoonId: 'iris', kwartaal: '2026-Q4', vestiging: 'v', minutenBinnen: 130 * 60, minutenBuiten: 160 * 60 }, [tarief])
    expect(k).toHaveLength(3)
    expect(k.reduce((s, x) => s + x.minutenBinnen, 0)).toBe(7800)
    expect(k.reduce((s, x) => s + x.bonus, 0)).toBe(290 * 1000)
    expect(k.reduce((s, x) => s + x.loon, 0)).toBe(160 * 1500)
  })
  it('zonder tarief wordt niets verzonnen, maar wel gemeld', () => {
    const k = kostenVanUren({ persoonId: 'x', kwartaal: '2026-Q4', vestiging: null, minutenBinnen: 60, minutenBuiten: 0 }, [])
    expect(k.every((x) => x.tariefOntbreekt && x.bonus === 0)).toBe(true)
  })
  it('uren lezen', () => {
    expect([leesUren('130'), leesUren('130,5'), leesUren('7:30'), leesUren(''), leesUren('abc'), leesUren('-3')]).toEqual([7800, 7830, 450, 0, null, null])
  })
  it('vestiging uit de klanten: waar de meeste klanten zitten', () => {
    expect(vestigingUitKlanten(['bergeijk', 'budel', 'bergeijk'], new Map([['bergeijk', 'v1'], ['budel', 'v2']]))).toBe('v1')
    expect(vestigingUitKlanten([], new Map())).toBeNull()
  })
})
