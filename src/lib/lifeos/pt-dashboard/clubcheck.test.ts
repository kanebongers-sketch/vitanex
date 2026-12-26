import { describe, expect, it } from 'vitest'
import { PUNTEN, cijferVan, clubcheckStats, leesCheckInvoer, leesMaand, plusMaanden, type ClubCheck } from './clubcheck'

const check = (over: Partial<ClubCheck>): ClubCheck => ({ id: 'x', club: 'budel', datum: '2027-01-10', scores: {}, opmerkingen: {}, notitie: null, ...over })

describe('club check', () => {
  it('heeft precies 8 punten met unieke sleutels', () => {
    expect(PUNTEN).toHaveLength(8)
    expect(new Set(PUNTEN.map((p) => p.sleutel)).size).toBe(8)
  })

  it('invoer: club, datum niet in de toekomst, scores 1 tot 10, minstens een', () => {
    const goed = leesCheckInvoer({ club: 'budel', datum: '2027-01-10', scores: { schoon: 8, kleding: null }, opmerkingen: { schoon: ' Kleedkamer netjes ', sfeer: '' } }, '2027-01-10')
    expect(goed).toEqual({ club: 'budel', datum: '2027-01-10', scores: { schoon: 8 }, opmerkingen: { schoon: 'Kleedkamer netjes' }, notitie: null })
    expect(leesCheckInvoer({ club: 'parijs', datum: '2027-01-10', scores: { schoon: 8 } }, '2027-01-10')).toEqual({ fout: 'Kies een club.' })
    expect(leesCheckInvoer({ club: 'budel', datum: '2027-01-11', scores: { schoon: 8 } }, '2027-01-10')).toHaveProperty('fout')
    expect(leesCheckInvoer({ club: 'budel', datum: '2027-01-10', scores: { schoon: 11 } }, '2027-01-10')).toHaveProperty('fout')
    expect(leesCheckInvoer({ club: 'budel', datum: '2027-01-10', scores: { schoon: 7.5 } }, '2027-01-10')).toHaveProperty('fout')
    expect(leesCheckInvoer({ club: 'budel', datum: '2027-01-10', scores: { onbekend: 7 } }, '2027-01-10')).toHaveProperty('fout')
    expect(leesCheckInvoer({ club: 'budel', datum: '2027-01-10', scores: {} }, '2027-01-10')).toEqual({ fout: 'Geef minstens een punt een score.' })
  })

  it('cijfer van een bezoek = gemiddelde van de beoordeelde punten', () => {
    expect(cijferVan({ scores: { schoon: 8, kleding: 6, sfeer: 7 } })).toBe(7)
    expect(cijferVan({ scores: { schoon: 9, kleding: 8 } })).toBe(8.5)
    expect(cijferVan({ scores: {} })).toBeNull()
  })

  it('maanden: per kalendermaand, over de jaargrens', () => {
    expect(plusMaanden('2027-01', -1)).toBe('2026-12')
    expect(plusMaanden('2026-12', 1)).toBe('2027-01')
    expect(leesMaand('2027-13', '2027-02-03')).toBe('2027-02')
    expect(leesMaand('2027-01', '2027-02-03')).toBe('2027-01')
  })

  it('statistieken per maand, per club en per punt', () => {
    const checks = [
      check({ datum: '2027-01-05', scores: { schoon: 6, kleding: 8 } }),
      check({ datum: '2027-01-19', scores: { schoon: 8, kleding: 8 } }),
      check({ club: 'eersel', datum: '2027-01-12', scores: { schoon: 9, veiligheid: 4 } }),
      check({ datum: '2026-12-15', scores: { schoon: 5 } }),
    ]
    const s = clubcheckStats(checks, '2027-01', '2027-01-26')
    expect(s.bezoeken).toBe(3)
    // Budel: bezoeken 7 en 8 → 7,5; Eersel: 6,5; samen het gemiddelde van de drie bezoeken.
    expect(s.cijfer).toBe(7.2)
    expect(s.zwakste).toEqual({ punt: 'veiligheid', gemiddelde: 4 })
    const budel = s.clubs.find((c) => c.club === 'budel')!
    expect(budel).toMatchObject({ bezoekenMaand: 2, cijferMaand: 7.5, cijferVorigeMaand: 5, punten: { schoon: 7, kleding: 8 } })
    expect(budel.laatste).toEqual({ datum: '2027-01-19', cijfer: 8, dagenGeleden: 7 })
    expect(budel.trend.slice(-2)).toEqual([5, 7.5])
    expect(s.trendMaanden).toEqual(['2026-08', '2026-09', '2026-10', '2026-11', '2026-12', '2027-01'])
    const bladel = s.clubs.find((c) => c.club === 'bladel')!
    expect(bladel).toMatchObject({ bezoekenMaand: 0, cijferMaand: null, laatste: null })
  })
})
