import { describe, expect, test } from 'vitest'
import { plaats, positie, uurBereik } from './tijdlijn'

describe('plaats', () => {
  test('los na elkaar: elk een hele kolom', () => {
    const p = plaats([{ id: 'a', begin: '08:00', eind: '14:00' }, { id: 'b', begin: '14:00', eind: '21:30' }])
    expect(p.get('a')).toEqual({ kolom: 0, kolommen: 1 })
    expect(p.get('b')).toEqual({ kolom: 0, kolommen: 1 })
  })
  test('overlap zoals maandag in Someren: lang blok links, de rest ernaast', () => {
    const p = plaats([
      { id: 'pim', begin: '08:00', eind: '15:00' },
      { id: 'mededeling', begin: '08:00', eind: '09:00' },
      { id: 'michael', begin: '15:00', eind: '21:30' },
      { id: 'chris', begin: '17:30', eind: '21:30' },
      { id: 'claudia', begin: '17:30', eind: '21:30' },
    ])
    expect(p.get('pim')).toEqual({ kolom: 0, kolommen: 2 })
    expect(p.get('mededeling')).toEqual({ kolom: 1, kolommen: 2 })
    expect(p.get('michael')).toEqual({ kolom: 0, kolommen: 3 })
    expect(new Set([p.get('chris')?.kolom, p.get('claudia')?.kolom])).toEqual(new Set([1, 2]))
  })
  test('een vrije kolom wordt hergebruikt', () => {
    const p = plaats([
      { id: 'a', begin: '08:00', eind: '18:00' },
      { id: 'b', begin: '09:00', eind: '10:00' },
      { id: 'c', begin: '11:00', eind: '12:00' },
    ])
    expect(p.get('c')).toEqual({ kolom: 1, kolommen: 2 })
  })
})

describe('bereik en positie', () => {
  test('standaard 7 tot 22, ruimer als nodig', () => {
    expect(uurBereik([{ begin: '08:00', eind: '21:30' }])).toEqual({ van: 7, tot: 22 })
    expect(uurBereik([{ begin: '06:00', eind: '23:00' }])).toEqual({ van: 6, tot: 23 })
  })
  test('positie in procenten', () => {
    expect(positie('07:00', '22:00', { van: 7, tot: 22 })).toEqual({ boven: 0, hoogte: 100 })
    const p = positie('14:30', '22:00', { van: 7, tot: 22 })
    expect(p.boven).toBe(50)
    expect(p.hoogte).toBe(50)
  })
})
