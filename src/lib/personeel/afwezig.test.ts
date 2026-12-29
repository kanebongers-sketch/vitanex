import { describe, expect, it } from 'vitest'
import { afwezigheidUit, dagenVan, deelIn, vanVestiging, type Afwezigheid } from './afwezig'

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
