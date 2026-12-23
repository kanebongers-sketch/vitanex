// ─── PT Financials — rapportages (PUUR) ─────────────────────────────────────
// Een bron voor het scherm en de Excel-export: de pagina toont precies deze
// werkbladen en de export schrijft precies deze werkbladen. Zo staat er in
// Excel altijd hetzelfde als op het scherm, met dezelfde filters.

import { maandReeks, rangschik } from './dashboard'
import type { FinFilters } from './filters'
import { maandenIn, maandPeriode } from './periode'
import { bereken, type Invoer, type Resultaat } from './resultaat'
import type { Cel, Werkblad } from './xlsx-schrijver'

export interface RapportMeta {
  vestigingen: readonly { id: string; naam: string; actief: boolean }[]
  medewerkers: readonly { id: string; naam: string }[]
  categorieen: readonly { id: string; naam: string }[]
  afgesloten: readonly string[]
  abonnementen: { perVestiging: Record<string, number>; perPt: Record<string, number> }
}

export const RAPPORTEN = [
  { sleutel: 'samenvatting', label: 'Samenvatting' },
  { sleutel: 'maanden', label: 'Per maand' },
  { sleutel: 'vestigingen', label: 'Per vestiging' },
  { sleutel: 'medewerkers', label: 'Per PT-medewerker' },
  { sleutel: 'kosten', label: 'Kosten per categorie' },
  { sleutel: 'btw', label: 'Btw' },
] as const

export type RapportSleutel = (typeof RAPPORTEN)[number]['sleutel']

const WINST = { bruto: 'Brutowinst', operationeel: 'Operationeel resultaat', netto: 'Nettowinst' } as const
/** "november 2026" in plaats van de korte grafieklabel. */
export function maandVol(sleutel: string): string {
  const [j, mm] = sleutel.split('-').map(Number)
  return maandPeriode(j, mm).label
}

const pct = (bp: number | null): Cel => (bp === null ? '–' : { pct: bp })
const uren = (r: Resultaat) => Math.round(((r.personeel.minutenBinnen + r.personeel.minutenBuiten) / 60) * 10) / 10

function omzetCel(r: Resultaat, f: FinFilters): Cel {
  return { euro: f.btw === 'incl' ? r.omzet.incl : r.omzet.excl }
}

/** De filterregels bovenaan elk werkblad, zodat een losse export altijd zegt wat erin staat. */
export function filterRegels(f: FinFilters, m: RapportMeta): Cel[][] {
  const naam = (lijst: readonly { id: string; naam: string }[], id: string | null) => (id ? (lijst.find((x) => x.id === id)?.naam ?? 'onbekend') : 'Alle')
  const dicht = maandenIn(f.periode).filter((x) => m.afgesloten.includes(x))
  return [
    ['Periode', f.periode.label],
    ['Vestiging', naam(m.vestigingen, f.vestiging)],
    ["PT'er", naam(m.medewerkers, f.pt)],
    ['Kostencategorie', naam(m.categorieen, f.categorie)],
    ['Omzet', f.btw === 'incl' ? 'inclusief btw' : 'exclusief btw'],
    ['Winst', WINST[f.winst]],
    ['Afgesloten maanden', dicht.length ? dicht.map(maandVol).join(', ') : 'geen'],
  ]
}

function kopMet(f: FinFilters, kop: string[], m: RapportMeta, rijen: Cel[][]): Cel[][] {
  return [kop.map((k) => ({ kop: k })), ...rijen, [], ...filterRegels(f, m)]
}

export function rapportage(inv: Invoer, f: FinFilters, m: RapportMeta): Record<RapportSleutel, Werkblad> {
  const basis = { vestiging: f.vestiging, persoonId: f.pt, categorieId: f.categorie }
  const r = bereken(inv, { ...basis, periode: f.periode })
  const winst = f.winst === 'bruto' ? r.brutowinst : f.winst === 'operationeel' ? r.operationeel : r.netto
  const omzetKop = `Omzet ${f.btw === 'incl' ? 'incl.' : 'excl.'} btw`

  const samenvatting: Werkblad = {
    naam: 'Samenvatting',
    breedtes: [36, 18],
    rijen: kopMet(f, ['Onderdeel', 'Bedrag'], m, [
      [omzetKop, omzetCel(r, f)],
      ["Aantal incasso's", r.omzet.transacties],
      ['Bonus PT-uren', { euro: r.personeel.bonus }],
      ['Uurloon buiten vaste werktijden', { euro: r.personeel.loon }],
      ['Werkgeverslasten', { euro: r.personeel.lasten }],
      ['Vaste extra personeelskosten', { euro: r.personeel.extra }],
      ['Personeelskosten totaal', { euro: r.personeel.totaal }],
      ['Brutowinst', { euro: r.brutowinst }],
      ['Operationele kosten', { euro: r.kosten.operationeel }],
      ['Vaste vestigingskosten', { euro: r.vasteVestigingskosten }],
      ['Operationeel resultaat', { euro: r.operationeel }],
      ['Kosten alleen netto', { euro: r.kosten.netto }],
      ['Nettowinst', { euro: r.netto }],
      [`Marge (${WINST[f.winst].toLowerCase()})`, pct(r.marges[f.winst])],
      [`${WINST[f.winst]} gekozen`, { euro: winst }],
      ['Break-even omzet (alle kosten, excl. btw)', { euro: r.breakEven.alles }],
      ['PT-uren', uren(r)],
      ["PT'ers met uren zonder tarief", r.ontbreekt.sessiesZonderTarief],
      ["Incasso's zonder PT'er", r.ontbreekt.transactiesZonderPt],
    ]),
  }

  const maanden = maandenIn(f.periode)
  const maandRijen = maandReeks(inv, maanden, basis).map((p, i) => {
    const mr = bereken(inv, { ...basis, periode: { van: `${maanden[i]}-01`, tot: `${maanden[i]}-31` } })
    return [maandVol(p.maand), omzetCel(mr, f), { euro: p.personeel }, { euro: p.kosten }, { euro: mr.brutowinst }, { euro: mr.operationeel }, { euro: p.winst }, pct(mr.marges[f.winst]), m.afgesloten.includes(p.maand) ? 'afgesloten' : 'open'] as Cel[]
  })
  const perMaand: Werkblad = {
    naam: 'Per maand',
    breedtes: [16, 16, 16, 16, 16, 18, 16, 10, 12],
    rijen: kopMet(f, ['Maand', omzetKop, 'Personeel', 'Kosten totaal', 'Brutowinst', 'Operationeel', 'Nettowinst', 'Marge', 'Status'], m, maandRijen),
  }

  const ves = rangschik(m.vestigingen.filter((v) => v.actief && (!f.vestiging || v.id === f.vestiging)), inv, { periode: f.periode, persoonId: f.pt, categorieId: f.categorie }, 'vestiging', m.abonnementen.perVestiging)
  const perVestiging: Werkblad = {
    naam: 'Per vestiging',
    breedtes: [6, 24, 16, 16, 16, 18, 10, 12],
    rijen: kopMet(f, ['Rang', 'Vestiging', omzetKop, 'Personeel', 'Overige kosten', 'Operationeel', 'Marge', 'Abonnementen'], m,
      ves.map((v, i) => [i + 1, v.naam, omzetCel(v.r, f), { euro: v.r.personeel.totaal }, { euro: v.r.kosten.operationeel + v.r.kosten.netto + v.r.vasteVestigingskosten }, { euro: v.r.operationeel }, pct(v.r.marges.operationeel), v.abonnementen])),
  }

  const pts = rangschik(m.medewerkers.filter((x) => !f.pt || x.id === f.pt), inv, { periode: f.periode, vestiging: f.vestiging }, 'persoonId', m.abonnementen.perPt)
  const perMedewerker: Werkblad = {
    naam: 'Per PT-medewerker',
    breedtes: [6, 24, 16, 10, 16, 16, 16, 16, 10],
    rijen: kopMet(f, ['Rang', "PT'er", omzetKop, 'PT-uren', 'Bonus', 'Uurloon', 'Personeel totaal', 'Opbrengst na personeel', 'Marge'], m,
      pts.map((p, i) => [i + 1, p.naam, omzetCel(p.r, f), uren(p.r), { euro: p.r.personeel.bonus }, { euro: p.r.personeel.loon }, { euro: p.r.personeel.totaal }, { euro: p.r.brutowinst }, pct(p.r.marges.bruto)])),
  }

  const cats = new Map(m.categorieen.map((c) => [c.id, c.naam]))
  const catRijen = Object.entries(r.kosten.perCategorie)
    .sort((a, b) => b[1] - a[1])
    .map(([id, bedrag]) => [id === 'zonder' ? 'Zonder categorie' : (cats.get(id) ?? 'Onbekende categorie'), { euro: bedrag }, pct(r.totaleKosten > 0 ? Math.round((bedrag * 10000) / r.totaleKosten) : null)] as Cel[])
  const kosten: Werkblad = {
    naam: 'Kosten per categorie',
    breedtes: [32, 16, 12],
    rijen: kopMet(f, ['Categorie', 'Excl. btw', 'Deel van alle kosten'], m, [
      ...catRijen,
      ['Personeelskosten (PT-uren)', { euro: r.personeel.totaal }, pct(r.totaleKosten > 0 ? Math.round((r.personeel.totaal * 10000) / r.totaleKosten) : null)],
      ['Vaste vestigingskosten', { euro: r.vasteVestigingskosten }, pct(r.totaleKosten > 0 ? Math.round((r.vasteVestigingskosten * 10000) / r.totaleKosten) : null)],
      ['Totaal', { euro: r.totaleKosten }, null],
      ['Niet meegeteld (categorie op niet meetellen)', { euro: r.kosten.uitgesloten }, null],
    ]),
  }

  const btw: Werkblad = {
    naam: 'Btw',
    breedtes: [32, 16],
    rijen: kopMet(f, ['Onderdeel', 'Bedrag'], m, [
      ['Omzet inclusief btw', { euro: r.omzet.incl }],
      ['Omzet exclusief btw', { euro: r.omzet.excl }],
      ['Ontvangen btw', { euro: r.btw.ontvangen }],
      ['Aftrekbare voorbelasting', { euro: r.btw.voorbelasting }],
      ['Af te dragen btw', { euro: r.btw.afdragen }],
      ['Niet-aftrekbare btw (telt als kosten)', { euro: r.kosten.nietAftrekbareBtw }],
    ]),
  }

  return { samenvatting, maanden: perMaand, vestigingen: perVestiging, medewerkers: perMedewerker, kosten, btw }
}

export function leesRapport(v: unknown): RapportSleutel | 'alles' {
  return RAPPORTEN.some((r) => r.sleutel === v) ? (v as RapportSleutel) : 'alles'
}
