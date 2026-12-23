import { describe, expect, it } from 'vitest'
import { pakUit, zipInhoud } from '@/lib/club/leden/import/zip'
import { ruweXlsx } from './tabel-lezen'
import { bladNaam, crc32, kolomLetters, maakXlsx } from './xlsx-schrijver'

describe('xlsx-schrijver', () => {
  it('crc32 klopt met de standaardwaarde', () => {
    expect(crc32(new TextEncoder().encode('123456789'))).toBe(0xcbf43926)
  })
  it('kolomletters', () => {
    expect([0, 25, 26, 27, 701, 702].map(kolomLetters)).toEqual(['A', 'Z', 'AA', 'AB', 'ZZ', 'AAA'])
  })
  it('werkbladnamen zijn geldig en uniek', () => {
    const g = new Set<string>()
    expect(bladNaam('Per vestiging', g)).toBe('Per vestiging')
    expect(bladNaam('per vestiging', g)).toBe('per vestiging 2')
    expect(bladNaam('a/b:c*d?[e]', g)).toBe('a b c d  e')
    expect(bladNaam('x'.repeat(40), g)).toHaveLength(31)
  })
  it('de werkmap is terug te lezen, met bedragen als getallen', async () => {
    const b = maakXlsx([
      { naam: 'Samenvatting', rijen: [[{ kop: 'Wat' }, { kop: 'Bedrag' }], ['Omzet', { euro: 123456 }], ['Marge', { pct: 1525 }], ['=SOM(A1)', 3], ['Café & <test>', null]] },
      { naam: 'Tweede', rijen: [['x']] },
    ])
    const t = await ruweXlsx(b)
    expect(t.rijen).toEqual([['Wat', 'Bedrag'], ['Omzet', '1234.56'], ['Marge', '0.1525'], ["'=SOM(A1)", '3'], ['Café & <test>']])
    const items = zipInhoud(b)
    expect(items.map((i) => i.naam)).toContain('xl/worksheets/sheet2.xml')
    const stijl = new TextDecoder().decode((await pakUit(b, items, 'xl/styles.xml')) ?? new Uint8Array())
    expect(stijl).toContain('#,##0.00')
  })
})
