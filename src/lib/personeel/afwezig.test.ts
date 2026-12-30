import { describe, expect, it } from 'vitest'
import { afwezigheidUit, dagenVan, deelIn, inPeriode, isAfwezigOp, laatsteZiektedag, standTekst, vanVestiging, type Afwezigheid } from './afwezig'

const a = (x: Partial<Afwezigheid>): Afwezigheid => ({
  id: x.id ?? 'a', medewerkerId: 'm1', soort: 'ziek', van: '2026-12-28', tot: null, status: 'gemeld', opmerking: null, behandeldDoor: null, ...x,
})

describe('deelIn', () => {
  it('zet elke melding in precies een groep', () => {
    const lijst = [
      a({ id: 'ziek' }),
      a({ id: 'aanvraag', soort: 'verlof', status: 'aangevraagd', van: '2027-01-10', tot: '2027-01-12' }),
      a({ id: 'loopt', soort: 'verlof', status: 'goedgekeurd', van: '2026-12-27', tot: '2026-12-30' }),
      a({ id: 'voorbij', soort: 'verlof', status: 'goedgekeurd', van: '2026-12-01', tot: '2026-12-05' }),
      a({ id: 'beter', status: 'beter', van: '2026-12-10', tot: '2026-12-12' }),
      a({ id: 'nee', soort: 'verlof', status: 'afgewezen', van: '2027-02-01', tot: '2027-02-02' }),
    ]
    const d = deelIn(lijst, '2026-12-29')
    expect(d.ziek.map((x) => x.id)).toEqual(['ziek'])
    expect(d.aanvragen.map((x) => x.id)).toEqual(['aanvraag'])
    expect(d.verlof.map((x) => x.id)).toEqual(['loopt'])
    expect(d.eerder.map((x) => x.id)).toEqual(['nee', 'beter', 'voorbij'])
  })
})

describe('ziek met een einde', () => {
  const vandaag = '2026-12-29'
  it('na de einddatum niet meer ziek, tot en met die dag wel', () => {
    expect(deelIn([a({ tot: '2026-12-28' })], vandaag).eerder).toHaveLength(1)
    expect(deelIn([a({ tot: vandaag })], vandaag).ziek).toHaveLength(1)
    expect(standTekst(a({ tot: '2026-12-28' }), vandaag)).toBe('Ziek geweest')
    expect(standTekst(a({}), vandaag)).toBe('Ziek')
  })
  it('beter gemeld vanaf morgen is vandaag nog ziek', () => {
    const b = a({ status: 'beter', tot: laatsteZiektedag('2026-12-28', '2026-12-30') })
    expect(b.tot).toBe(vandaag)
    expect(deelIn([b], vandaag).ziek).toHaveLength(1)
    expect(deelIn([b], '2026-12-30').eerder).toHaveLength(1)
    expect(laatsteZiektedag('2026-12-28', '2026-12-28')).toBe('2026-12-28')
  })
  it('isAfwezigOp: ziek loopt door, een aanvraag telt niet', () => {
    expect(isAfwezigOp(a({}), '2027-03-01')).toBe(true)
    expect(isAfwezigOp(a({}), '2026-12-27')).toBe(false)
    expect(isAfwezigOp(a({ soort: 'verlof', status: 'aangevraagd', tot: '2027-01-01' }), vandaag)).toBe(false)
    expect(isAfwezigOp(a({ soort: 'verlof', status: 'goedgekeurd', tot: vandaag }), vandaag)).toBe(true)
  })
  it('inPeriode: alles wat de week raakt', () => {
    const lijst = [a({ id: '1' }), a({ id: '2', tot: '2026-12-28' }), a({ id: '3', van: '2027-02-01' })]
    expect(inPeriode(lijst, '2026-12-29', '2027-01-04').map((x) => x.id)).toEqual(['1'])
  })
})

describe('dagenVan', () => {
  it('telt tot en met, ziek zonder einde tot vandaag', () => {
    expect(dagenVan({ van: '2026-12-28', tot: '2026-12-28' }, '2026-12-29')).toBe(1)
    expect(dagenVan({ van: '2026-12-28', tot: null }, '2026-12-29')).toBe(2)
    expect(dagenVan({ van: '2026-03-28', tot: '2026-03-30' }, '2026-12-29')).toBe(3)
  })
})

describe('vanVestiging', () => {
  it('houdt alleen het team van de vestiging over', () => {
    const team = [{ id: 'm1', vestigingen: ['someren' as const] }, { id: 'm2', vestigingen: ['budel' as const] }]
    const lijst = [a({ id: 'x', medewerkerId: 'm1' }), a({ id: 'y', medewerkerId: 'm2' })]
    expect(vanVestiging(lijst, team, 'someren').map((x) => x.id)).toEqual(['x'])
    expect(vanVestiging(lijst, team, null)).toHaveLength(2)
  })
})

describe('afwezigheidUit', () => {
  it('weigert onbekende soort of status', () => {
    expect(afwezigheidUit({ id: '1', medewerker_id: 'm', van: '2026-01-01', soort: 'vakantie', status: 'gemeld' })).toBeNull()
    expect(afwezigheidUit({ id: '1', medewerker_id: 'm', van: '2026-01-01', soort: 'ziek', status: 'raar' })).toBeNull()
    expect(afwezigheidUit({ id: '1', medewerker_id: 'm', van: '2026-01-01', soort: 'ziek', status: 'gemeld' })?.tot).toBeNull()
  })
})
