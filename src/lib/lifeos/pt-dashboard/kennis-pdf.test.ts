import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, test } from 'vitest'
import type { KennisItem } from './kennis'
import { beeldVan } from './kennis-beeld'
import { kennisBestandsnaam, kolomBreedtes, maakKennisPdf, pdfTekst } from './kennis-pdf'

const ITEM: KennisItem = {
  slug: 'pt-protocol',
  titel: 'Werkwijze PT',
  ondertitel: 'Van lead tot verlenging.',
  categorie: 'protocollen',
  bron: null,
  documentId: null,
  secties: [
    {
      id: 'kort',
      kop: 'In een oogopslag',
      blokken: [
        { soort: 'tekst', tekst: 'Bel binnen 12 uur → plan de intake.' },
        { soort: 'lijst', titel: 'Vragen', items: ['Waarom nu?', 'Wat zit in de weg?'] },
        { soort: 'stappen', items: ['Bellen', 'Intake', 'Start'] },
        { soort: 'tabel', titel: 'Afspraken', kolommen: ['Wat', 'Afspraak'], rijen: Array.from({ length: 40 }, (_, i) => [`Regel ${i}`, 'Een wat langere uitleg die over meer regels kan lopen en dus moet afbreken.']) },
        { soort: 'tip', titel: 'Regel 1', tekst: 'Wat niet in de app staat, is niet gebeurd.' },
      ],
    },
  ],
}

describe('kennis-pdf', () => {
  test('tekens die Helvetica niet kent worden omgezet of vallen weg', () => {
    expect(pdfTekst('12 uur → intake, ≥ 2x')).toBe('12 uur -> intake, >= 2x')
    expect(pdfTekst('€299 · café – “goed”')).toBe('€299 · café – “goed”')
    expect(pdfTekst('Top 💪')).toBe('Top ')
  })

  test('bestandsnaam zonder rare tekens', () => {
    expect(kennisBestandsnaam('Werkwijze PT')).toBe('Werkwijze-PT.pdf')
    expect(kennisBestandsnaam('Abonnementen (klantversie)')).toBe('Abonnementen-klantversie.pdf')
    expect(kennisBestandsnaam('Café · ')).toBe('Cafe.pdf')
    expect(kennisBestandsnaam('***')).toBe('Document.pdf')
  })

  test('kolommen vullen samen precies de breedte', () => {
    for (const n of [1, 2, 3, 5]) {
      const b = kolomBreedtes(n, 480)
      expect(b).toHaveLength(n)
      expect(b.reduce((a, x) => a + x, 0)).toBeCloseTo(480)
    }
  })

  test('maakt een echte pdf, ook met een lange tabel over meer paginas', async () => {
    const pdf = await maakKennisPdf(ITEM, null)
    expect(pdf.subarray(0, 5).toString()).toBe('%PDF-')
    const paginas = pdf.toString('latin1').match(/\/Type \/Page\b/g)?.length ?? 0
    expect(paginas).toBeGreaterThanOrEqual(2)
  })

  test('elk document heeft een omslagfoto die bestaat', () => {
    for (const slug of ['pt-protocol', 'intake', 'fit-guide', 'iets-nieuws']) {
      const b = beeldVan(slug, 'overig')
      expect(readFileSync(join(process.cwd(), 'public', 'fitfactory', `${b}-breed-1000.webp`)).length).toBeGreaterThan(1000)
    }
  })
})
