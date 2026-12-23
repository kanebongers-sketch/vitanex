// ─── PT Financials — het dashboard opbouwen (PUUR) ──────────────────────────
// Alles volgt uit `bereken`: KPI's, maandreeksen, de vergelijking per vestiging
// en per PT'er, en de waarschuwingen. Zo zijn de cijfers op elk scherm en in
// elke export gelijk.

import type { Cent } from './geld'
import { maandenIn, maandPeriode, type Periode } from './periode'
import { bereken, type Filter, type Invoer, type Resultaat } from './resultaat'

export interface Rangrij {
  id: string
  naam: string
  r: Resultaat
  abonnementen: number
}

export interface MaandPunt {
  maand: string
  omzet: Cent
  kosten: Cent
  winst: Cent
  personeel: Cent
}

export interface WaarschuwingRegels {
  margeMinBp: number
  personeelMaxBp: number
  omzetDalingBp: number
  kostenStijgingBp: number
}

export const STANDAARD_WAARSCHUWINGEN: WaarschuwingRegels = { margeMinBp: 1500, personeelMaxBp: 5000, omzetDalingBp: 1000, kostenStijgingBp: 2500 }

export interface Waarschuwing {
  soort: 'verlies' | 'marge' | 'personeel' | 'omzet' | 'kosten'
  wie: string
  tekst: string
}

export function leesWaarschuwingRegels(ruw: unknown): WaarschuwingRegels {
  const o = (typeof ruw === 'object' && ruw !== null ? ruw : {}) as Record<string, unknown>
  const bp = (v: unknown, std: number) => (Number.isInteger(v) && (v as number) >= 0 && (v as number) <= 10000 ? (v as number) : std)
  return {
    margeMinBp: bp(o.margeMinBp, STANDAARD_WAARSCHUWINGEN.margeMinBp),
    personeelMaxBp: bp(o.personeelMaxBp, STANDAARD_WAARSCHUWINGEN.personeelMaxBp),
    omzetDalingBp: bp(o.omzetDalingBp, STANDAARD_WAARSCHUWINGEN.omzetDalingBp),
    kostenStijgingBp: bp(o.kostenStijgingBp, STANDAARD_WAARSCHUWINGEN.kostenStijgingBp),
  }
}

/** Een punt per maand van de reeks; alleen de maanden die de invoer echt dekt. */
export function maandReeks(inv: Invoer, maanden: readonly string[], f: Omit<Filter, 'periode'>): MaandPunt[] {
  return maanden.map((m) => {
    const [j, mm] = m.split('-').map(Number)
    const r = bereken(inv, { ...f, periode: maandPeriode(j, mm) })
    return { maand: m, omzet: r.omzet.excl, kosten: r.totaleKosten, winst: r.netto, personeel: r.personeel.totaal }
  })
}

/** De twaalf maanden tot en met het einde van de periode. */
export function reeksMaanden(p: Pick<Periode, 'tot'>): string[] {
  const [j, m] = p.tot.split('-').map(Number)
  const start = m === 12 ? `${j}-01-01` : `${j - 1}-${String(m + 1).padStart(2, '0')}-01`
  return maandenIn({ van: start, tot: p.tot })
}

export function rangschik<T extends { id: string; naam: string }>(
  items: readonly T[],
  inv: Invoer,
  f: Filter,
  sleutel: 'vestiging' | 'persoonId',
  abonnementen: Record<string, number>,
): Rangrij[] {
  return items
    .map((x) => ({ id: x.id, naam: x.naam, r: bereken(inv, { ...f, [sleutel]: x.id }), abonnementen: abonnementen[x.id] ?? 0 }))
    .sort((a, b) => (sleutel === 'vestiging' ? b.r.operationeel - a.r.operationeel : b.r.brutowinst - a.r.brutowinst) || a.naam.localeCompare(b.naam, 'nl'))
}

function pct(bp: number): string {
  return `${(bp / 100).toLocaleString('nl-NL', { maximumFractionDigits: 1 })}%`
}

/** Waarschuwingen op de gekozen periode, per vestiging en voor het geheel, tegen de vorige periode. */
export function waarschuwingen(nu: readonly Rangrij[], vorige: ReadonlyMap<string, Resultaat>, regels: WaarschuwingRegels): Waarschuwing[] {
  const uit: Waarschuwing[] = []
  for (const v of nu) {
    const r = v.r
    if (r.omzet.excl === 0 && r.totaleKosten === 0) continue
    if (r.operationeel < 0) uit.push({ soort: 'verlies', wie: v.naam, tekst: 'Draait verlies (operationeel resultaat onder nul).' })
    else if (r.marges.operationeel !== null && r.marges.operationeel < regels.margeMinBp) uit.push({ soort: 'marge', wie: v.naam, tekst: `Winstmarge ${pct(r.marges.operationeel)}, onder de grens van ${pct(regels.margeMinBp)}.` })
    if (r.omzet.excl > 0 && (r.personeel.totaal * 10000) / r.omzet.excl > regels.personeelMaxBp) uit.push({ soort: 'personeel', wie: v.naam, tekst: `Personeelskosten zijn ${pct(Math.round((r.personeel.totaal * 10000) / r.omzet.excl))} van de omzet (grens ${pct(regels.personeelMaxBp)}).` })
    const oud = vorige.get(v.id)
    if (oud && oud.omzet.excl > 0) {
      const daling = Math.round(((oud.omzet.excl - r.omzet.excl) * 10000) / oud.omzet.excl)
      if (daling > regels.omzetDalingBp) uit.push({ soort: 'omzet', wie: v.naam, tekst: `Omzet ${pct(daling)} lager dan de vorige periode.` })
    }
    const kostenNu = r.kosten.operationeel + r.kosten.netto
    const kostenOud = oud ? oud.kosten.operationeel + oud.kosten.netto : 0
    if (oud && kostenOud > 0) {
      const stijging = Math.round(((kostenNu - kostenOud) * 10000) / kostenOud)
      if (stijging > regels.kostenStijgingBp) uit.push({ soort: 'kosten', wie: v.naam, tekst: `Overige kosten ${pct(stijging)} hoger dan de vorige periode.` })
    }
  }
  return uit
}
