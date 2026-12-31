import { describe, expect, it } from 'vitest'
import type { UrenDienst } from './rooster-opslag'
import { deadlineVan, exportRegels, gewerktMin, magDoorgeven, inStukken, naarCsv, periodeVan, schuif, urenStand, urenVast } from './uren'

const d = (x: Partial<UrenDienst>): UrenDienst => ({
  id: 'd', vestiging: 'someren', datum: '2026-12-22', begin: '09:00', eind: '17:00', medewerkerId: 'm1', status: 'gepland', uursoort: 'werk',
  notitie: null, demo: false, gewerktBegin: null, gewerktEind: null, pauzeMin: 0, uurStatus: 'gepland', urenOpmerking: null, ...x,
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

describe('doorgeven voor de 16e', () => {
  const periode = periodeVan('2027-01-18')
  it('de deadline is de 16e van de maand waarin de periode afloopt', () => {
    expect(deadlineVan(periode)).toBe('2027-01-16')
    expect(deadlineVan(periodeVan('2026-12-20'))).toBe('2026-12-16')
  })
  it('vanaf een week ervoor kan de hele periode, daarvoor alleen wat begonnen is', () => {
    const straks = { datum: '2027-01-18', begin: '08:00' }
    expect(magDoorgeven(straks, new Date('2027-01-08T12:00:00Z'))).toBe(false)
    expect(magDoorgeven(straks, new Date('2027-01-09T12:00:00Z'))).toBe(true)
    expect(magDoorgeven({ datum: '2027-01-08', begin: '08:00' }, new Date('2027-01-08T12:00:00Z'))).toBe(true)
    // De volgende periode hoort nog niet bij deze deadline.
    expect(magDoorgeven({ datum: '2027-01-21', begin: '08:00' }, new Date('2027-01-16T12:00:00Z'))).toBe(false)
  })
})

describe('gewerktMin', () => {
  it('neemt de doorgegeven tijd min pauze, anders de planning', () => {
    expect(gewerktMin(d({}))).toBe(480)
    expect(gewerktMin(d({ gewerktBegin: '09:15', gewerktEind: '17:30', pauzeMin: 30 }))).toBe(465)
  })
})

describe('urenStand', () => {
  it('telt per status en de doorgegeven uren', () => {
    const s = urenStand([
      d({ id: '1', datum: '2026-12-22' }),
      d({ id: '2', datum: '2026-12-30' }),
      d({ id: '3', uurStatus: 'doorgegeven', gewerktBegin: '09:00', gewerktEind: '13:00' }),
      d({ id: '4', medewerkerId: null }),
      d({ id: '5', uursoort: 'ziek' }),
    ])
    expect(s).toEqual([{ medewerkerId: 'm1', gepland: 2, doorgegeven: 1, verwerkt: 0, minuten: 240 }])
  })
})

describe('export', () => {
  it('neemt alleen doorgegeven uren en schrijft veilige CSV', () => {
    const r = exportRegels([d({ uurStatus: 'doorgegeven', urenOpmerking: 'later; weg' }), d({ id: 'x' })], () => 'Test')
    expect(r).toHaveLength(2)
    expect(r[1][6]).toBe('8,00')
    expect(naarCsv(r).split('\r\n')[1]).toContain('"later; weg"')
  })
})

describe('formules in de export', () => {
  it('zet een aanhalingsteken voor een cel die Excel als formule leest', () => {
    for (const x of ['=1+1', '+31', '-2', '@SUM(A1)', '\tx', '\rx']) expect(naarCsv([[x]]).replace(/^"/, ''), JSON.stringify(x)).toMatch(/^'/)
    expect(naarCsv([['=HYPERLINK("a";"b")']])).toBe('"\'=HYPERLINK(""a"";""b"")"')
    expect(naarCsv([['Jan', '8,00', '2026-12-21']])).toBe('Jan;8,00;2026-12-21')
  })
})

describe('vast', () => {
  it('alleen verwerkt ligt vast', () => {
    expect((['gepland', 'doorgegeven', 'verwerkt'] as const).map((uurStatus) => urenVast({ uurStatus }))).toEqual([false, false, true])
  })
  it('knipt een lange lijst zonder iets te missen', () => {
    const lijst = Array.from({ length: 1201 }, (_, i) => i)
    expect(inStukken(lijst, 500).map((x) => x.length)).toEqual([500, 500, 201])
    expect(inStukken(lijst, 500).flat()).toEqual(lijst)
    expect(inStukken([], 500)).toEqual([])
  })
})
