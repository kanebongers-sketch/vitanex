import { describe, expect, test } from 'vitest'
import type { LeadNotitie } from './leads'
import { GEEN_GEHOOR, pogingenZonderGehoor, volgendePoging, wachtTekst } from './opvolgreeks'

const m = (tekst: string): LeadNotitie => ({ id: tekst, datum: '2027-01-10', tekst, door: null, aangemaaktOp: '2027-01-10T10:00:00Z', status: null, opvolgdatum: null, opvolgtijd: null })
const lead = (...teksten: string[]) => ({ logboek: teksten.map(m) })

describe('opvolgreeks', () => {
  test('telt alleen geen gehoor op rij, nieuwste eerst', () => {
    expect(pogingenZonderGehoor(lead())).toBe(0)
    expect(pogingenZonderGehoor(lead(GEEN_GEHOOR, GEEN_GEHOOR, 'Gesproken, denkt erover na', GEEN_GEHOOR))).toBe(2)
    expect(pogingenZonderGehoor({ logboek: undefined })).toBe(0)
  })

  test('dag 0, 1, 3, 7 en 14, daarna afsluiten', () => {
    expect(volgendePoging(lead())).toEqual({ soort: 'opnieuw', poging: 1, wachtDagen: 1 })
    expect(volgendePoging(lead(GEEN_GEHOOR))).toEqual({ soort: 'opnieuw', poging: 2, wachtDagen: 2 })
    expect(volgendePoging(lead(GEEN_GEHOOR, GEEN_GEHOOR))).toEqual({ soort: 'opnieuw', poging: 3, wachtDagen: 4 })
    expect(volgendePoging(lead(GEEN_GEHOOR, GEEN_GEHOOR, GEEN_GEHOOR))).toEqual({ soort: 'opnieuw', poging: 4, wachtDagen: 7 })
    expect(volgendePoging(lead(GEEN_GEHOOR, GEEN_GEHOOR, GEEN_GEHOOR, GEEN_GEHOOR))).toEqual({ soort: 'afsluiten', poging: 5 })
  })

  test('leesbare wachttijd', () => {
    expect([1, 2, 4, 7].map(wachtTekst)).toEqual(['morgen', 'over 2 dagen', 'over 4 dagen', 'over een week'])
  })
})
