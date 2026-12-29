import { describe, expect, it } from 'vitest'
import type { UrenDienst } from './rooster-opslag'
import { exportRegels, gewerktMin, naarCsv, periodeVan, schuif, urenStand } from './uren'

const d = (x: Partial<UrenDienst>): UrenDienst => ({
  id: 'd', vestiging: 'someren', datum: '2026-12-22', begin: '09:00', eind: '17:00', medewerkerId: 'm1', status: 'gepland', uursoort: 'werk',
  notitie: null, demo: false, gewerktBegin: null, gewerktEind: null, pauzeMin: 0, uurStatus: 'gepland', urenOpmerking: null, goedgekeurdDoor: null, ...x,
})

describe('periodeVan', () => {
  it('loopt van de 21e tot en met de 20e, ook over de jaarwisseling', () => {
    expect(periodeVan('2026-12-29')).toEqual({ van: '2026-12-21', tot: '2027-01-20' })
    expect(periodeVan('2026-12-20')).toEqual({ van: '2026-11-21', tot: '2026-12-20' })
    expect(periodeVan('2027-01-05')).toEqual({ van: '2026-12-21', tot: '2027-01-20' })
    expect(schuif(periodeVan('2026-12-29'), -1)).toEqual({ van: '2026-11-21', tot: '2026-12-20' })
    expect(schuif(periodeVan('2026-12-29'), 1)).toEqual({ van: '2027-01-21', tot: '2027-02-20' })
  })
})

describe('gewerktMin', () => {
  it('neemt de doorgegeven tijd min pauze, anders de planning', () => {
    expect(gewerktMin(d({}))).toBe(480)
    expect(gewerktMin(d({ gewerktBegin: '09:15', gewerktEind: '17:30', pauzeMin: 30 }))).toBe(465)
  })
})

describe('urenStand', () => {
  it('telt per status en wat te laat is', () => {
    const s = urenStand([
      d({ id: '1', datum: '2026-12-22' }),
      d({ id: '2', datum: '2026-12-30' }),
      d({ id: '3', uurStatus: 'doorgegeven', gewerktBegin: '09:00', gewerktEind: '13:00' }),
      d({ id: '4', medewerkerId: null }),
      d({ id: '5', uursoort: 'ziek' }),
    ], '2026-12-29')
    expect(s).toEqual([{ medewerkerId: 'm1', gepland: 2, doorgegeven: 1, goedgekeurd: 0, verwerkt: 0, minuten: 240, teLaat: 1 }])
  })
})

describe('export', () => {
  it('neemt alleen goedgekeurde uren en schrijft veilige CSV', () => {
    const r = exportRegels([d({ uurStatus: 'goedgekeurd', urenOpmerking: 'later; weg' }), d({ id: 'x' })], () => 'Test')
    expect(r).toHaveLength(2)
    expect(r[1][6]).toBe('8,00')
    expect(naarCsv(r).split('\r\n')[1]).toContain('"later; weg"')
  })
})
