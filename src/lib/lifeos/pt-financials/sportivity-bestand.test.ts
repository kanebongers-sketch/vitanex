import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, test } from 'vitest'
import { leesBestand } from './import-opslag'
import { herkenKolommen, leesRegels, vestigingVan } from './sportivity'

// Een echt .xlsx-bestand (gemaakt met Excel-software, met titelregel, datums in
// Excel-opmaak en een Nederlands kopje met trema), door dezelfde lezer als de upload.

const BESTAND = new Uint8Array(readFileSync(join(__dirname, '__fixtures__', 'sportivity-voorbeeld.xlsx')))

describe('Sportivity-export uit een echt Excel-bestand', () => {
  test('lezen, kolommen herkennen, alleen geïncasseerd telt', async () => {
    const g = await leesBestand('incasso.xlsx', BESTAND)
    expect(g.ok).toBe(true)
    if (!g.ok) return
    const k = herkenKolommen(g.tabel.koppen)
    expect(k.bedrag).toBe(4)
    expect(k.datum).toBe(5)
    const r = leesRegels(g.tabel, k, { standaardDatum: null, standaardBtw: 2100 })
    expect(r.map((x) => [x.klantNaam, x.telt, x.datum, x.bedragIncl])).toEqual([
      ['Testklant Een', true, '2027-01-28', 29900],
      ['Testklant Twee', false, '2027-01-28', 51900],
      ['Testklant Drie', false, '2027-01-28', 39900],
      ['Testklant Vier', true, '2027-01-28', 16900],
    ])
    const v = [{ id: 'e', naam: 'Eindhoven', sportivityNamen: ['eindhoven', 'boschdijk', 'tongelre'] }]
    expect(vestigingVan(r[3].vestigingTekst, v)).toBe('e')
  })

  test('CSV met titelregel en puntkomma, Nederlandse bedragen', async () => {
    const csv = 'Rapport PT januari\n\nNaam;Abonnement;Vestiging;Geïncasseerd bedrag;Datum;Status\nTestklant Een;PT 1x;Budel;"1.299,50";31-01-2027;Betaald\nTestklant Twee;PT 2x;Eersel;519,00;31-01-2027;Open\n'
    const g = await leesBestand('export.csv', new TextEncoder().encode(csv))
    expect(g.ok).toBe(true)
    if (!g.ok) return
    const r = leesRegels(g.tabel, herkenKolommen(g.tabel.koppen), { standaardDatum: null, standaardBtw: 2100 })
    expect(r.map((x) => [x.klantNaam, x.telt, x.bedragIncl])).toEqual([['Testklant Een', true, 129950], ['Testklant Twee', false, 51900]])
  })

  test('oud .xls wordt eerlijk geweigerd met uitleg', async () => {
    const g = await leesBestand('oud.xls', new Uint8Array([0xd0, 0xcf, 0x11, 0xe0]))
    expect(g).toMatchObject({ ok: false })
    if (!g.ok) expect(g.fout).toMatch(/opslaan als \.xlsx|sla het op als \.xlsx/i)
  })
})
