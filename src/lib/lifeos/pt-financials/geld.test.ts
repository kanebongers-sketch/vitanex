import { describe, expect, test } from 'vitest'
import { euro, leesBedrag, leesBtw, maakIncl, marge, procent, som, splitsIncl } from './geld'

describe('geld en btw', () => {
  test('splitsen inclusief btw telt altijd exact op', () => {
    expect(splitsIncl(29900, 2100)).toEqual({ excl: 24711, btw: 5189, incl: 29900 })
    expect(splitsIncl(10900, 900)).toEqual({ excl: 10000, btw: 900, incl: 10900 })
    expect(splitsIncl(5000, 0)).toEqual({ excl: 5000, btw: 0, incl: 5000 })
    for (const incl of [1, 99, 12345, 31900, 61900, -29900]) {
      const s = splitsIncl(incl, 2100)
      expect(s.excl + s.btw).toBe(incl)
    }
  })

  test('creditnota (negatief) splitst symmetrisch', () => {
    expect(splitsIncl(-29900, 2100)).toEqual({ excl: -24711, btw: -5189, incl: -29900 })
  })

  test('exclusief naar inclusief', () => {
    expect(maakIncl(10000, 2100)).toEqual({ excl: 10000, btw: 2100, incl: 12100 })
  })

  test('marge in basispunten, geen deling door nul', () => {
    expect(marge(2500, 10000)).toBe(2500)
    expect(marge(-500, 10000)).toBe(-500)
    expect(marge(100, 0)).toBeNull()
    expect(procent(2500)).toBe('25%')
    expect(procent(null)).toBe('–')
  })

  test('bedragen lezen zoals ze in Excel en op facturen staan', () => {
    expect(leesBedrag('1.234,56')).toBe(123456)
    expect(leesBedrag('1234.56')).toBe(123456)
    expect(leesBedrag('€ 299,00')).toBe(29900)
    expect(leesBedrag('299')).toBe(29900)
    expect(leesBedrag('-12,5')).toBe(-1250)
    expect(leesBedrag('1,234,567.89')).toBe(123456789)
    expect(leesBedrag(299.5)).toBe(29950)
    expect(leesBedrag('abc')).toBeNull()
    expect(leesBedrag('')).toBeNull()
  })

  test('btw-percentages', () => {
    expect(leesBtw('21%')).toBe(2100)
    expect(leesBtw(9)).toBe(900)
    expect(leesBtw(0.21)).toBe(2100)
    expect(leesBtw('0')).toBe(0)
    expect(leesBtw('x')).toBeNull()
  })

  test('som en weergave', () => {
    expect(som([100, 250, -50])).toBe(300)
    expect(euro(123456)).toMatch(/1\.234,56/)
  })
})
