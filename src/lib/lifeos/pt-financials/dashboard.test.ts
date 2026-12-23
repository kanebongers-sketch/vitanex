import { describe, expect, test } from 'vitest'
import { leesWaarschuwingRegels, maandReeks, rangschik, reeksMaanden, STANDAARD_WAARSCHUWINGEN, waarschuwingen } from './dashboard'
import { maandPeriode } from './periode'
import { bereken, type Invoer, type Transactie } from './resultaat'

const tr = (id: string, datum: string, vestiging: string, bedragIncl: number): Transactie => ({ id, datum, bedragIncl, btwBp: 0, vestiging, persoonId: null })
const inv: Invoer = {
  transacties: [tr('1', '2027-01-05', 'budel', 100000), tr('2', '2027-01-06', 'eersel', 20000), tr('3', '2026-12-05', 'eersel', 50000)],
  personeel: [], extra: [],
  kosten: [{ id: 'k', datum: '2027-01-10', excl: 30000, btw: 0, btwAftrekbaar: true, soort: 'vestiging', vestiging: 'eersel', categorieId: null, teltIn: 'operationeel' }],
  vast: [],
}
const VES = [{ id: 'budel', naam: 'Budel' }, { id: 'eersel', naam: 'Eersel' }]

describe('dashboard', () => {
  test('twaalf maanden tot het einde van de periode', () => {
    const m = reeksMaanden(maandPeriode(2027, 1))
    expect(m).toHaveLength(12)
    expect(m[0]).toBe('2026-02')
    expect(m[11]).toBe('2027-01')
    expect(reeksMaanden(maandPeriode(2027, 12))[0]).toBe('2027-01')
  })

  test('maandreeks volgt bereken', () => {
    const r = maandReeks(inv, ['2026-12', '2027-01'], {})
    expect(r.map((p) => p.omzet)).toEqual([50000, 120000])
  })

  test('vestigingen gerangschikt op winst, met abonnementen', () => {
    const rij = rangschik(VES, inv, { periode: maandPeriode(2027, 1) }, 'vestiging', { budel: 3 })
    expect(rij.map((x) => x.naam)).toEqual(['Budel', 'Eersel'])
    expect(rij[0].abonnementen).toBe(3)
  })

  test('waarschuwingen: verlies en omzetdaling tegen de vorige periode', () => {
    const jan = maandPeriode(2027, 1)
    const nu = rangschik(VES, inv, { periode: jan }, 'vestiging', {})
    const vorige = new Map(VES.map((v) => [v.id, bereken(inv, { periode: maandPeriode(2026, 12), vestiging: v.id })]))
    const w = waarschuwingen(nu, vorige, STANDAARD_WAARSCHUWINGEN)
    expect(w.find((x) => x.wie === 'Eersel' && x.soort === 'verlies')).toBeDefined()
    expect(w.find((x) => x.wie === 'Eersel' && x.soort === 'omzet')?.tekst).toMatch(/60%/)
    expect(w.some((x) => x.wie === 'Budel')).toBe(false)
  })

  test('regels lezen met standaarden', () => {
    expect(leesWaarschuwingRegels({ margeMinBp: 2000, personeelMaxBp: 'x' })).toEqual({ ...STANDAARD_WAARSCHUWINGEN, margeMinBp: 2000 })
  })
})
