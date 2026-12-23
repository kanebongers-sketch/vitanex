import { describe, expect, test } from 'vitest'
import { factuurPosten, terugkerendePosten, type CategorieRij, type TerugkerendPost } from './kosten'

const cats = new Map<string, CategorieRij>([
  ['soft', { id: 'soft', naam: 'Software', teltIn: 'netto', standaard: true, actief: true }],
  ['mark', { id: 'mark', naam: 'Marketing', teltIn: 'operationeel', standaard: true, actief: true }],
])
const tp = (over: Partial<TerugkerendPost> = {}): TerugkerendPost => ({
  id: 'p', excl: 5000, btw: 1050, btwAftrekbaar: true, soort: 'algemeen', vestiging: null, categorieId: 'soft', frequentie: 'maand', start: '2026-11-01', eind: null, actief: true, ...over,
})

describe('kostenposten', () => {
  test('factuur neemt de telling van zijn categorie over', () => {
    const [p] = factuurPosten([{ id: '1', factuurdatum: '2027-01-05', excl: 100, btw: 21, btwAftrekbaar: true, soort: 'algemeen', vestiging: null, categorieId: 'mark', terugkerendId: null }], cats)
    expect(p.teltIn).toBe('operationeel')
  })

  test('maandelijks: een post per maand binnen start en eind', () => {
    const p = terugkerendePosten([tp({ eind: '2027-01-31' })], [], cats, { van: '2026-10-01', tot: '2027-03-31' })
    expect(p.map((x) => x.datum)).toEqual(['2026-11-01', '2026-12-01', '2027-01-01'])
  })

  test('jaarlijks: alleen in de maand van de start', () => {
    const p = terugkerendePosten([tp({ frequentie: 'jaar', start: '2026-03-15' })], [], cats, { van: '2026-01-01', tot: '2027-12-31' })
    expect(p.map((x) => x.datum)).toEqual(['2026-03-01', '2027-03-01'])
  })

  test('nooit dubbel: een maand met gekoppelde factuur slaat de post over', () => {
    const p = terugkerendePosten([tp()], [{ terugkerendId: 'p', factuurdatum: '2026-12-10' }], cats, { van: '2026-11-01', tot: '2027-01-31' })
    expect(p.map((x) => x.datum)).toEqual(['2026-11-01', '2027-01-01'])
  })

  test('gestopte post telt niet', () => {
    expect(terugkerendePosten([tp({ actief: false })], [], cats, { van: '2026-11-01', tot: '2026-12-31' })).toEqual([])
  })

  test('eigen periode midden in de maand: de maand telt een keer', () => {
    const p = terugkerendePosten([tp()], [], cats, { van: '2027-01-10', tot: '2027-01-20' })
    expect(p).toHaveLength(1)
    expect(p[0].datum).toBe('2027-01-10')
  })
})
