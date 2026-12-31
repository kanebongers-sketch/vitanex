import { describe, expect, it } from 'vitest'
import { sleepNaar, zelfdeVak, type Vak } from './slepen'

const bereik = { van: 7, tot: 22 }
const van: Vak = { dag: 'ma', begin: 9 * 60, eind: 13 * 60 }

describe('sleepNaar', () => {
  it('verplaatst per kwartier en houdt de duur', () => {
    expect(sleepNaar({ soort: 'verplaats', van, start: 600 }, { dag: 'wo', minuut: 668 }, bereik)).toEqual({ dag: 'wo', begin: 615, eind: 855 })
  })
  it('alleen een andere dag laat een schuine begintijd staan', () => {
    const scheef = { dag: 'ma', begin: 550, eind: 700 }
    expect(sleepNaar({ soort: 'verplaats', van: scheef, start: 600 }, { dag: 'di', minuut: 603 }, bereik)).toEqual({ ...scheef, dag: 'di' })
  })
  it('blijft binnen de uren op het scherm', () => {
    expect(sleepNaar({ soort: 'verplaats', van, start: 600 }, { dag: 'ma', minuut: 0 }, bereik)).toMatchObject({ begin: 420, eind: 660 })
    expect(sleepNaar({ soort: 'verplaats', van, start: 600 }, { dag: 'ma', minuut: 1400 }, { van: 7, tot: 24 })).toMatchObject({ begin: 1185, eind: 1425 })
  })
  it('langer en korter trekken: nooit korter dan een kwartier, hooguit 14 uur, altijd dezelfde dag', () => {
    const rek = (minuut: number) => sleepNaar({ soort: 'rek', van, start: 780 }, { dag: 'vr', minuut }, { van: 0, tot: 24 })
    expect(rek(850)).toEqual({ dag: 'ma', begin: 540, eind: 855 })
    expect(rek(100).eind).toBe(555)
    expect(rek(1439).eind).toBe(540 + 14 * 60)
  })
  it('nieuw: omlaag en omhoog trekken', () => {
    const g = { soort: 'nieuw' as const, van: { dag: 'ma', begin: 0, eind: 0 }, start: 605 }
    expect(sleepNaar(g, { dag: 'di', minuut: 722 }, bereik)).toEqual({ dag: 'ma', begin: 600, eind: 720 })
    expect(sleepNaar(g, { dag: 'ma', minuut: 540 }, bereik)).toEqual({ dag: 'ma', begin: 540, eind: 615 })
    expect(sleepNaar(g, { dag: 'ma', minuut: 602 }, bereik)).toEqual({ dag: 'ma', begin: 600, eind: 615 })
  })
  it('herkent dat er niets veranderde', () => {
    expect(zelfdeVak(van, { ...van })).toBe(true)
    expect(zelfdeVak(van, { ...van, dag: 'di' })).toBe(false)
  })
})
