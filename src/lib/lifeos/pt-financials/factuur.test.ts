import { describe, expect, it } from 'vitest'
import { bestandSoort, leesAiVoorstel, leesFactuurVelden, leverancierSleutel, watOntbreekt, zoekDubbel, type FactuurVelden } from './factuur'

const CAT = [{ id: '11111111-1111-4111-8111-111111111111', naam: 'Software' }]
const basis: FactuurVelden = {
  leverancier: 'Acme B.V.', factuurnummer: 'F-001', factuurdatum: '2026-11-03', vervaldatum: '2026-12-03',
  excl: 10000, btwBp: 2100, btw: 2100, incl: 12100, omschrijving: null, categorieId: CAT[0].id,
  soort: 'algemeen', vestigingId: null, btwAftrekbaar: true, terugkerend: 'eenmalig',
}

describe('bestandSoort', () => {
  it('herkent op de inhoud, niet op de naam', () => {
    expect(bestandSoort(new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d]))).toBe('pdf')
    expect(bestandSoort(new Uint8Array([0xff, 0xd8, 0xff, 0xe0]))).toBe('jpg')
    expect(bestandSoort(new Uint8Array([0x89, 0x50, 0x4e, 0x47]))).toBe('png')
    expect(bestandSoort(new Uint8Array([0x50, 0x4b, 0x03, 0x04]))).toBe('xlsx')
    expect(bestandSoort(new TextEncoder().encode('<html>'))).toBeNull()
  })
})

describe('leverancierSleutel', () => {
  it('negeert rechtsvorm, hoofdletters en leestekens', () => {
    expect(leverancierSleutel('Acme B.V.')).toBe(leverancierSleutel('ACME bv'))
    expect(leverancierSleutel('Café Noord VOF')).toBe('cafenoord')
    expect(leverancierSleutel('B.V.')).toBeNull()
  })
})

describe('watOntbreekt', () => {
  it('een volledige factuur is klaar', () => {
    expect(watOntbreekt(basis)).toEqual([])
  })
  it('meldt ontbrekende velden en bedragen die niet optellen', () => {
    expect(watOntbreekt({ ...basis, factuurnummer: null, categorieId: null })).toEqual(['factuurnummer', 'kostencategorie'])
    expect(watOntbreekt({ ...basis, incl: 12101 })).toContain('excl + btw is niet gelijk aan incl')
    expect(watOntbreekt({ ...basis, vervaldatum: '2026-10-01' })).toContain('vervaldatum ligt voor de factuurdatum')
  })
})

describe('leesFactuurVelden', () => {
  it('weigert vestigingskosten zonder vestiging en rare datums', () => {
    expect(leesFactuurVelden({ ...basis, soort: 'vestiging' }).ok).toBe(false)
    expect(leesFactuurVelden({ ...basis, factuurdatum: '2026-13-01' }).ok).toBe(false)
    expect(leesFactuurVelden({ ...basis, excl: 12.5 }).ok).toBe(false)
  })
  it('haalt de vestiging weg bij algemene kosten', () => {
    const r = leesFactuurVelden({ ...basis, vestigingId: '22222222-2222-4222-8222-222222222222' })
    expect(r.ok && r.waarde.vestigingId).toBeNull()
  })
})

describe('leesAiVoorstel', () => {
  it('leest bedragen in euro en zoekt de categorie op naam', () => {
    const v = leesAiVoorstel({ is_factuur: true, leverancier: 'Acme', factuurnummer: 'F-1', factuurdatum: '2026-11-03', vervaldatum: null, bedrag_excl: '100.00', btw_percentage: 21, btw_bedrag: '21,00', bedrag_incl: '€ 121,00', omschrijving: 'Licentie', categorie: 'software', terugkerend: 'maandelijks' }, CAT)
    expect(v).toMatchObject({ excl: 10000, btw: 2100, incl: 12100, btwBp: 2100, categorieId: CAT[0].id, terugkerend: 'maandelijks', bedragenKloppen: true })
  })
  it('vult een ontbrekend bedrag alleen aan uit de andere twee en neemt niets blind over', () => {
    const v = leesAiVoorstel({ bedrag_excl: '100', btw_bedrag: '21', bedrag_incl: null, factuurdatum: 'gisteren', categorie: 'Bestaat niet', terugkerend: 'onbekend' }, CAT)
    expect(v).toMatchObject({ incl: 12100, factuurdatum: null, categorieId: null, categorieTekst: 'Bestaat niet', terugkerend: null })
    const w = leesAiVoorstel({ bedrag_excl: '100', btw_bedrag: '20', bedrag_incl: '121' }, CAT)
    expect(w?.bedragenKloppen).toBe(false)
  })
  it('geen object = geen voorstel', () => {
    expect(leesAiVoorstel('tekst', CAT)).toBeNull()
  })
})

describe('zoekDubbel', () => {
  const bestaand = [{ id: 'a', leverancierSleutel: 'acme', factuurnummer: 'f-001', factuurdatum: '2026-11-03', incl: 12100, status: 'goedgekeurd' as const }]
  it('zelfde leverancier en nummer is zeker dubbel', () => {
    expect(zoekDubbel({ ...basis, factuurnummer: 'F 001' }, null, bestaand)).toEqual({ soort: 'zeker', id: 'a' })
  })
  it('zelfde leverancier, datum en bedrag is misschien dubbel', () => {
    expect(zoekDubbel({ ...basis, factuurnummer: 'F-999' }, null, bestaand)).toEqual({ soort: 'misschien', id: 'a' })
  })
  it('telt zichzelf en verwijderde facturen niet', () => {
    expect(zoekDubbel(basis, 'a', bestaand)).toBeNull()
    expect(zoekDubbel(basis, null, [{ ...bestaand[0], status: 'verwijderd' }])).toBeNull()
  })
})
