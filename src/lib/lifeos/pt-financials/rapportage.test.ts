import { describe, expect, it } from 'vitest'
import type { FinFilters } from './filters'
import { maandPeriode } from './periode'
import { filterRegels, rapportage } from './rapportage'
import type { Invoer } from './resultaat'

const inv: Invoer = {
  transacties: [
    { id: 'a', datum: '2026-11-03', bedragIncl: 12100, btwBp: 2100, vestiging: 'v1', persoonId: 'p1' },
    { id: 'b', datum: '2026-11-04', bedragIncl: 6050, btwBp: 2100, vestiging: 'v2', persoonId: 'p2' },
  ],
  personeel: [{ persoonId: 'p1', vestiging: 'v1', datum: '2026-11-05', minutenBinnen: 60, minutenBuiten: 0, tijdOnbekend: false, tariefOntbreekt: false, uurloonOntbreekt: false, bonus: 1000, loon: 0, lasten: 0 }],
  extra: [],
  kosten: [{ id: 'k', datum: '2026-11-06', excl: 2000, btw: 420, btwAftrekbaar: true, soort: 'algemeen', vestiging: null, categorieId: 'c1', teltIn: 'netto' }],
  vast: [],
}
const meta = {
  vestigingen: [{ id: 'v1', naam: 'Budel', actief: true }, { id: 'v2', naam: 'Eersel', actief: true }],
  medewerkers: [{ id: 'p1', naam: 'Indy' }, { id: 'p2', naam: 'Damian' }],
  categorieen: [{ id: 'c1', naam: 'Software' }],
  afgesloten: ['2026-11'],
  abonnementen: { perVestiging: {}, perPt: {} },
}
const f: FinFilters = { periode: maandPeriode(2026, 11), vestiging: null, pt: null, categorie: null, btw: 'excl', winst: 'netto' }

describe('rapportage', () => {
  it('de samenvatting volgt bereken en de filters', () => {
    const r = rapportage(inv, f, meta)
    const rij = (naam: string) => r.samenvatting.rijen.find((x) => x[0] === naam)?.[1]
    expect(rij('Omzet excl. btw')).toEqual({ euro: 15000 })
    expect(rij('Nettowinst')).toEqual({ euro: 12000 })
    expect(rapportage(inv, { ...f, btw: 'incl' }, meta).samenvatting.rijen[1]).toEqual(['Omzet incl. btw', { euro: 18150 }])
  })
  it('rangschikt vestigingen en houdt een gekozen vestiging aan', () => {
    expect(rapportage(inv, f, meta).vestigingen.rijen.slice(1, 3).map((x) => x[1])).toEqual(['Budel', 'Eersel'])
    expect(rapportage(inv, { ...f, vestiging: 'v2' }, meta).vestigingen.rijen[1][1]).toBe('Eersel')
  })
  it('elk werkblad noemt de filters en of de maand dicht is', () => {
    const regels = filterRegels({ ...f, pt: 'p1' }, meta)
    expect(regels).toContainEqual(["PT'er", 'Indy'])
    expect(regels).toContainEqual(['Afgesloten maanden', 'november 2026'])
    for (const blad of Object.values(rapportage(inv, f, meta))) expect(blad.rijen.at(-7)?.[0]).toBe('Periode')
  })
})
