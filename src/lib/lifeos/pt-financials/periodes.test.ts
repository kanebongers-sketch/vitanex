import { describe, expect, it } from 'vitest'
import { kanAfsluiten, maakMomentopname, maandenVanKwartaal, metMomentopnamen } from './periodes'
import { bereken, type Invoer } from './resultaat'

const sessie = (datum: string, bonus: number) => ({ persoonId: 'p', vestiging: 'v', datum, minutenBinnen: 60, minutenBuiten: 0, tijdOnbekend: false, tariefOntbreekt: false, uurloonOntbreekt: false, bonus, loon: 0, lasten: 0 })
const live = (bonus: number): Invoer => ({
  transacties: [{ id: 't1', datum: '2026-03-10', bedragIncl: 12100, btwBp: 2100, vestiging: 'v', persoonId: 'p' }, { id: 't2', datum: '2026-04-10', bedragIncl: 12100, btwBp: 2100, vestiging: 'v', persoonId: 'p' }],
  personeel: [sessie('2026-03-11', bonus), sessie('2026-04-11', bonus)],
  extra: [],
  kosten: [],
  vast: [],
})

describe('afgesloten maanden', () => {
  it('een nieuw tarief verandert een afgesloten maand niet, een open maand wel', () => {
    const dicht = new Map([['2026-03', maakMomentopname(live(1000), '2026-03')]])
    const na = metMomentopnamen(live(1500), dicht) // tarief later verhoogd
    expect(bereken(na, { periode: { van: '2026-03-01', tot: '2026-03-31' } }).personeel.bonus).toBe(1000)
    expect(bereken(na, { periode: { van: '2026-04-01', tot: '2026-04-30' } }).personeel.bonus).toBe(1500)
  })
  it('telt niets dubbel: de live gegevens van een dichte maand vallen weg', () => {
    const dicht = new Map([['2026-03', maakMomentopname(live(1000), '2026-03')]])
    const r = bereken(metMomentopnamen(live(1000), dicht), { periode: { van: '2026-03-01', tot: '2026-04-30' } })
    expect(r.omzet.excl).toBe(20000)
    expect(r.personeel.sessies).toBe(2)
  })
  it('de momentopname bewaart het resultaat van dat moment', () => {
    const m = maakMomentopname(live(1000), '2026-03')
    expect(m.resultaat).toMatchObject({ brutowinst: 9000, omzet: { excl: 10000, btw: 2100 } })
  })
  it('alleen voorbije maanden kunnen dicht', () => {
    expect(kanAfsluiten('2026-11', '2026-12-23')).toBe(true)
    expect(kanAfsluiten('2026-12', '2026-12-23')).toBe(false)
    expect(maandenVanKwartaal(2026, 4)).toEqual(['2026-10', '2026-11', '2026-12'])
  })
})
