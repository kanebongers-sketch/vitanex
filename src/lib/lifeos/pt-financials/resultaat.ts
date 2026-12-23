// ─── PT Financials — het resultaat (PUUR, de enige rekenplek) ───────────────
// Elk dashboard, elke vestiging, elke PT'er, elke export en elke afgesloten
// periode rekent via `bereken`. Zo zijn alle cijfers overal gelijk.
//
// Definities (ook zo te zien op het scherm, `DEFINITIES`):
//   Omzet           = geïncasseerde bedragen uit Sportivity, exclusief btw.
//   Personeelskosten= bonus + uurloon buiten vaste werktijden + werkgeverslasten
//                     + vaste extra personeelskosten.
//   Brutowinst      = omzet − personeelskosten.
//   Operationeel    = brutowinst − kosten die "operationeel" tellen − vaste vestigingskosten.
//   Nettowinst      = operationeel − kosten die "netto" tellen (standaard: algemene kosten).
// Btw staat er los van: ontvangen btw (omzet) − aftrekbare voorbelasting (kosten) = af te dragen.
// Kosten tellen altijd exclusief btw; aftrekbare btw is nooit een kostenpost.

import { marge, som, splitsIncl, type BtwBp, type Cent } from './geld'
import { inPeriode, type Periode } from './periode'
import type { SessieKosten } from './personeel'

export interface Transactie {
  id: string
  datum: string
  bedragIncl: Cent
  btwBp: BtwBp
  vestiging: string | null
  persoonId: string | null
}

export type KostenSoort = 'algemeen' | 'vestiging' | 'personeel'
export type TeltIn = 'operationeel' | 'netto' | 'uitsluiten'

export interface Kostenpost {
  id: string
  datum: string
  excl: Cent
  btw: Cent
  /** Mag de btw als voorbelasting worden afgetrokken? Zo niet, dan is de btw een kostenpost. */
  btwAftrekbaar: boolean
  soort: KostenSoort
  vestiging: string | null
  categorieId: string | null
  teltIn: TeltIn
}

export interface ExtraPersoneel {
  persoonId: string
  maand: string
  extra: Cent
  lasten: Cent
}

export interface VasteVestigingskost {
  vestiging: string
  maand: string
  bedrag: Cent
}

export interface Invoer {
  transacties: readonly Transactie[]
  personeel: readonly SessieKosten[]
  extra: readonly ExtraPersoneel[]
  kosten: readonly Kostenpost[]
  vast: readonly VasteVestigingskost[]
}

export interface Filter {
  periode: Pick<Periode, 'van' | 'tot'>
  vestiging?: string | null
  persoonId?: string | null
  categorieId?: string | null
}

export interface Resultaat {
  omzet: { incl: Cent; excl: Cent; btw: Cent; transacties: number }
  personeel: { bonus: Cent; loon: Cent; lasten: Cent; extra: Cent; totaal: Cent; minutenBinnen: number; minutenBuiten: number; sessies: number; binnenKosten: Cent; buitenKosten: Cent }
  kosten: { operationeel: Cent; netto: Cent; uitgesloten: Cent; nietAftrekbareBtw: Cent; perCategorie: Record<string, Cent>; perSoort: Record<KostenSoort, Cent> }
  vasteVestigingskosten: Cent
  btw: { ontvangen: Cent; voorbelasting: Cent; afdragen: Cent }
  brutowinst: Cent
  operationeel: Cent
  netto: Cent
  totaleKosten: Cent
  marges: { bruto: number | null; operationeel: number | null; netto: number | null }
  ontbreekt: { sessiesZonderTijd: number; sessiesZonderTarief: number; uurloonOntbreekt: number; transactiesZonderVestiging: number; transactiesZonderPt: number }
  breakEven: { personeel: Cent; alles: Cent }
}

export const DEFINITIES: readonly { term: string; uitleg: string }[] = [
  { term: 'Omzet', uitleg: 'Alleen wat via Sportivity echt is geïncasseerd, exclusief btw. Abonnementen tellen niet als omzet.' },
  { term: 'Personeelskosten', uitleg: 'Bonus per gegeven PT-uur, plus het uurloon voor uren buiten de vaste werktijden, plus werkgeverslasten en vaste extra kosten als die zijn ingesteld.' },
  { term: 'Brutowinst', uitleg: 'Omzet min personeelskosten.' },
  { term: 'Operationeel resultaat', uitleg: 'Brutowinst min de kosten die bij een categorie op "operationeel" staan en de vaste vestigingskosten.' },
  { term: 'Nettowinst', uitleg: 'Operationeel resultaat min de kosten die op "netto" staan (standaard de algemene kosten).' },
  { term: 'Btw', uitleg: 'Geen omzet en geen winst. Ontvangen btw min aftrekbare voorbelasting is wat je afdraagt.' },
]

function rond(n: number): number {
  return Math.round(n)
}

function personeelsKosten(k: SessieKosten): Cent {
  return k.bonus + k.loon + k.lasten
}

export function bereken(inv: Invoer, f: Filter): Resultaat {
  const p = f.periode
  const vest = f.vestiging ?? null
  const pers = f.persoonId ?? null

  const trans = inv.transacties.filter((t) => inPeriode(t.datum, p) && (!vest || t.vestiging === vest) && (!pers || t.persoonId === pers))
  let omzetExcl = 0
  let omzetBtw = 0
  for (const t of trans) {
    const s = splitsIncl(t.bedragIncl, t.btwBp)
    omzetExcl += s.excl
    omzetBtw += s.btw
  }

  const sessies = inv.personeel.filter((k) => inPeriode(k.datum, p) && (!vest || k.vestiging === vest) && (!pers || k.persoonId === pers))
  // Vaste extra personeelskosten horen bij een persoon, niet bij een vestiging.
  const extra = vest ? [] : inv.extra.filter((e) => e.maand >= p.van.slice(0, 7) && e.maand <= p.tot.slice(0, 7) && (!pers || e.persoonId === pers))

  // Een PT'er is geen kostenplaats voor facturen: bij een filter op persoon tellen alleen zijn personeelskosten.
  const posten = pers
    ? []
    : inv.kosten.filter((k) => inPeriode(k.datum, p) && (!f.categorieId || k.categorieId === f.categorieId) && (!vest || (k.soort === 'vestiging' && k.vestiging === vest)))

  const perCategorie: Record<string, Cent> = {}
  const perSoort: Record<KostenSoort, Cent> = { algemeen: 0, vestiging: 0, personeel: 0 }
  let opex = 0
  let netKosten = 0
  let uit = 0
  let voorbelasting = 0
  let nietAftrekbaar = 0
  for (const k of posten) {
    // Niet-aftrekbare btw is wel een echte kostenpost.
    const kosten = k.excl + (k.btwAftrekbaar ? 0 : k.btw)
    if (k.btwAftrekbaar) voorbelasting += k.btw
    else nietAftrekbaar += k.btw
    if (k.teltIn === 'uitsluiten') {
      uit += kosten
      continue
    }
    perCategorie[k.categorieId ?? 'zonder'] = (perCategorie[k.categorieId ?? 'zonder'] ?? 0) + kosten
    perSoort[k.soort] += kosten
    if (k.teltIn === 'operationeel') opex += kosten
    else netKosten += kosten
  }

  const vast = pers ? 0 : som(inv.vast.filter((v) => v.maand >= p.van.slice(0, 7) && v.maand <= p.tot.slice(0, 7) && (!vest || v.vestiging === vest)).map((v) => v.bedrag))

  const bonus = som(sessies.map((k) => k.bonus))
  const loon = som(sessies.map((k) => k.loon))
  const lasten = som(sessies.map((k) => k.lasten)) + som(extra.map((e) => e.lasten))
  const extraTot = som(extra.map((e) => e.extra))
  const personeel = bonus + loon + lasten + extraTot
  const binnenKosten = som(sessies.map((k) => {
    const duur = k.minutenBinnen + k.minutenBuiten
    return duur === 0 ? personeelsKosten(k) : rond((personeelsKosten(k) * k.minutenBinnen) / duur)
  }))

  const brutowinst = omzetExcl - personeel
  const operationeel = brutowinst - opex - vast
  const netto = operationeel - netKosten
  const totaleKosten = personeel + opex + vast + netKosten

  return {
    omzet: { incl: omzetExcl + omzetBtw, excl: omzetExcl, btw: omzetBtw, transacties: trans.length },
    personeel: {
      bonus, loon, lasten, extra: extraTot, totaal: personeel,
      minutenBinnen: som(sessies.map((k) => k.minutenBinnen)),
      minutenBuiten: som(sessies.map((k) => k.minutenBuiten)),
      sessies: sessies.length,
      binnenKosten,
      buitenKosten: som(sessies.map(personeelsKosten)) - binnenKosten,
    },
    kosten: { operationeel: opex, netto: netKosten, uitgesloten: uit, nietAftrekbareBtw: nietAftrekbaar, perCategorie, perSoort },
    vasteVestigingskosten: vast,
    btw: { ontvangen: omzetBtw, voorbelasting, afdragen: omzetBtw - voorbelasting },
    brutowinst,
    operationeel,
    netto,
    totaleKosten,
    marges: { bruto: marge(brutowinst, omzetExcl), operationeel: marge(operationeel, omzetExcl), netto: marge(netto, omzetExcl) },
    ontbreekt: {
      sessiesZonderTijd: sessies.filter((k) => k.tijdOnbekend).length,
      sessiesZonderTarief: new Set(sessies.filter((k) => k.tariefOntbreekt).map((k) => k.persoonId)).size,
      uurloonOntbreekt: new Set(sessies.filter((k) => k.uurloonOntbreekt).map((k) => k.persoonId)).size,
      transactiesZonderVestiging: trans.filter((t) => t.vestiging === null).length,
      transactiesZonderPt: trans.filter((t) => t.persoonId === null).length,
    },
    breakEven: { personeel, alles: totaleKosten },
  }
}

/** Hoeveel omzet (exclusief btw) nodig is voor een gewenste nettomarge, en hoeveel er nog bij moet. */
export function omzetVoorMarge(r: Pick<Resultaat, 'totaleKosten' | 'omzet'>, margeBp: number): { nodig: Cent; extra: Cent } | null {
  if (margeBp >= 10000 || margeBp < 0) return null
  const nodig = Math.ceil((r.totaleKosten * 10000) / (10000 - margeBp))
  return { nodig, extra: Math.max(0, nodig - r.omzet.excl) }
}
