import { describe, expect, test } from 'vitest'
import { herkenKolommen, klantSleutel, leesDatum, leesRegels, statusTelt, vestigingVan, zoekKopregel, type Tabel } from './sportivity'

// Een export zoals Sportivity hem kan geven: titelregels boven de kop, NL-bedragen en datums.
const RUW = [
  ['Rapport incasso PT', '', '', '', '', ''],
  ['', '', '', '', '', ''],
  ['Lidnummer', 'Naam', 'Abonnement', 'Locatie', 'Geïncasseerd bedrag', 'Incassodatum', 'Status'],
  ['1001', 'Sanne de Vries', 'PT 1x per week', 'Fit Factory Budel', '299,00', '28-01-2027', 'Betaald'],
  ['1002', 'Mark Jansen', 'PT 2x per week', 'Fit Factory Eersel', '519,00', '28-01-2027', 'Mislukt'],
  ['1003', 'Lisa Bakker', 'PT duo', 'Budel', '399,00', '28-01-2027', 'Gepauzeerd'],
  ['1001', 'Sanne de Vries', 'PT 1x per week', 'Fit Factory Budel', '299,00', '28-01-2027', 'Betaald'],
  ['', '', '', '', '', '', ''],
]

function tabel(): Tabel {
  return zoekKopregel(RUW, RUW.map((_, i) => i + 1))
}

describe('Sportivity-import', () => {
  test('kopregel onder titelregels gevonden', () => {
    const t = tabel()
    expect(t.koppen[1]).toBe('Naam')
    expect(t.regels[0]).toBe(4)
  })

  test('kolommen herkend op naam, btw-bedrag nooit als omzet', () => {
    expect(herkenKolommen(tabel().koppen)).toEqual({ klant: 1, klantnummer: 0, abonnement: 2, vestiging: 3, bedrag: 4, datum: 5, status: 6, btw: null })
    expect(herkenKolommen(['Naam', 'Btw bedrag', 'Bedrag']).bedrag).toBe(2)
  })

  test('alleen geïncasseerd telt; mislukt en gepauzeerd niet', () => {
    const r = leesRegels(tabel(), herkenKolommen(tabel().koppen), { standaardDatum: null, standaardBtw: 2100 })
    expect(r.map((x) => x.telt)).toEqual([true, false, false, true])
    expect(r[1].reden).toMatch(/Mislukt/)
    expect(r[0]).toMatchObject({ datum: '2027-01-28', bedragIncl: 29900, klantSleutel: 'nr:1001', btwBp: 2100 })
  })

  test('twee gelijke regels in een bestand krijgen elk een eigen vingerafdruk; opnieuw lezen geeft dezelfde', () => {
    const k = herkenKolommen(tabel().koppen)
    const a = leesRegels(tabel(), k, { standaardDatum: null, standaardBtw: 2100 })
    const b = leesRegels(tabel(), k, { standaardDatum: null, standaardBtw: 2100 })
    expect(a[0].vingerafdruk).not.toBe(a[3].vingerafdruk)
    expect(a.map((x) => x.vingerafdruk)).toEqual(b.map((x) => x.vingerafdruk))
  })

  test('zonder datumkolom: de gekozen incassodatum, anders een fout per regel', () => {
    const t: Tabel = { koppen: ['Naam', 'Betaald bedrag'], rijen: [['Anna', '169']], regels: [2] }
    const k = herkenKolommen(t.koppen)
    expect(leesRegels(t, k, { standaardDatum: null, standaardBtw: 2100 })[0].reden).toBe('Geen geldige datum')
    expect(leesRegels(t, k, { standaardDatum: '2027-01-31', standaardBtw: 2100 })[0]).toMatchObject({ telt: true, datum: '2027-01-31', klantSleutel: 'naam:anna' })
  })

  test('statussen', () => {
    expect(statusTelt('Betaald')).toBe(true)
    expect(statusTelt('Geïncasseerd')).toBe(true)
    expect(statusTelt('Niet betaald')).toBe(false)
    expect(statusTelt('Storno')).toBe(false)
    expect(statusTelt('Actief')).toBe(false)
    expect(statusTelt('')).toBe(false)
  })

  test('datums en sleutels', () => {
    expect(leesDatum('28-01-2027')).toBe('2027-01-28')
    expect(leesDatum('2027-01-28')).toBe('2027-01-28')
    expect(leesDatum('31-02-2027')).toBeNull()
    expect(klantSleutel('  Sánne  de VRIES ', null)).toBe('naam:sanne de vries')
  })

  test('vestiging op naam of Sportivity-naam', () => {
    const v = [{ id: 'b', naam: 'Budel', sportivityNamen: ['budel'] }, { id: 'e', naam: 'Eindhoven', sportivityNamen: ['boschdijk', 'tongelre'] }]
    expect(vestigingVan('Fit Factory Budel', v)).toBe('b')
    expect(vestigingVan('Fit Factory Tongelre', v)).toBe('e')
    expect(vestigingVan('Onbekend', v)).toBeNull()
  })
})
