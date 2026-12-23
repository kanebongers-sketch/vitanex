import { describe, expect, test } from 'vitest'
import { eigenPeriode, jaarPeriode, kwartaalPeriode, leesPeriode, maandenIn, maandPeriode, vorigePeriode } from './periode'
import { geldendeBlokken, leesBlokken, minutenBinnen, STANDAARD_WERKTIJDEN, weekdagVan, type WerktijdRegels } from './werktijden'

describe('periodes', () => {
  test('maand, kwartaal, jaar', () => {
    expect(maandPeriode(2027, 2)).toMatchObject({ van: '2027-02-01', tot: '2027-02-28' })
    expect(maandPeriode(2028, 2).tot).toBe('2028-02-29')
    expect(kwartaalPeriode(2027, 4)).toMatchObject({ van: '2027-10-01', tot: '2027-12-31', label: 'Q4 2027' })
    expect(jaarPeriode(2027)).toMatchObject({ van: '2027-01-01', tot: '2027-12-31' })
    expect(eigenPeriode('2027-02-01', '2027-01-01')).toBeNull()
  })

  test('maanden in een periode, over de jaargrens', () => {
    expect(maandenIn({ van: '2026-11-15', tot: '2027-02-03' })).toEqual(['2026-11', '2026-12', '2027-01', '2027-02'])
  })

  test('vorige periode', () => {
    expect(vorigePeriode(maandPeriode(2027, 1))).toMatchObject({ van: '2026-12-01', tot: '2026-12-31' })
    expect(vorigePeriode(kwartaalPeriode(2027, 1)).label).toBe('Q4 2026')
    expect(vorigePeriode(eigenPeriode('2027-01-11', '2027-01-20')!)).toMatchObject({ van: '2027-01-01', tot: '2027-01-10' })
  })

  test('uit de adresbalk, met deze maand als standaard', () => {
    expect(leesPeriode({}, '2027-01-13')).toMatchObject({ soort: 'maand', van: '2027-01-01' })
    expect(leesPeriode({ periode: 'kwartaal', jaar: '2026', kwartaal: '3' }, '2027-01-13').label).toBe('Q3 2026')
    expect(leesPeriode({ periode: 'eigen', van: '2027-01-01', tot: '2027-01-15' }, '2027-01-13').soort).toBe('eigen')
  })
})

describe('werktijden', () => {
  test('weekdag: maandag is 0', () => {
    expect(weekdagVan('2027-01-11')).toBe(0)
    expect(weekdagVan('2027-01-17')).toBe(6)
  })

  test('standaard: doordeweeks 08 tot 17 binnen, avond en weekend erbuiten', () => {
    expect(minutenBinnen(STANDAARD_WERKTIJDEN, '2027-01-11', '10:00', 60)).toBe(60)
    expect(minutenBinnen(STANDAARD_WERKTIJDEN, '2027-01-11', '19:00', 60)).toBe(0)
    expect(minutenBinnen(STANDAARD_WERKTIJDEN, '2027-01-16', '10:00', 60)).toBe(0) // zaterdag
    expect(minutenBinnen(STANDAARD_WERKTIJDEN, '2027-01-11', '16:30', 60)).toBe(30) // over de grens
    expect(minutenBinnen(STANDAARD_WERKTIJDEN, '2027-01-11', '07:30', 60)).toBe(30)
  })

  test('medewerker gaat voor vestiging, vestiging voor standaard', () => {
    const r: WerktijdRegels = {
      standaard: STANDAARD_WERKTIJDEN,
      perVestiging: { eersel: [{ weekdag: 0, van: '12:00', tot: '20:00' }] },
      perMedewerker: { joey: [{ weekdag: 5, van: '09:00', tot: '13:00' }] },
    }
    expect(geldendeBlokken(r, 'joey', 'eersel')).toEqual(r.perMedewerker.joey)
    expect(geldendeBlokken(r, 'anna', 'eersel')).toEqual(r.perVestiging.eersel)
    expect(geldendeBlokken(r, 'anna', 'budel')).toBe(STANDAARD_WERKTIJDEN)
    expect(minutenBinnen(geldendeBlokken(r, 'anna', 'eersel'), '2027-01-11', '19:00', 60)).toBe(60)
  })

  test('blokken controleren', () => {
    expect(leesBlokken([{ weekdag: 0, van: '08:00', tot: '17:00' }])).toHaveLength(1)
    expect(leesBlokken([{ weekdag: 7, van: '08:00', tot: '17:00' }])).toBeNull()
    expect(leesBlokken([{ weekdag: 0, van: '17:00', tot: '08:00' }])).toBeNull()
  })
})
