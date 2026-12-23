// ─── PT Financials — tarieven en personeelskosten (PUUR) ────────────────────
// Elke PT'er heeft tarieven met een geldigheidsdatum. Een sessie op dag X
// gebruikt het tarief dat op X gold; een nieuw tarief verandert het verleden dus
// nooit. Afspraak (opdracht Kane 23-12-2026):
//  - standaard 10 euro bonus per PT-uur, per medewerker aan te passen;
//  - binnen vaste werktijden telt alleen de bonus (het uurloon is er toch al);
//  - buiten vaste werktijden tellen uurloon en bonus;
//  - werkgeverslasten (een percentage) komen bovenop loon en bonus als ze zijn ingesteld.
// Alleen een gegeven sessie is een gewerkt PT-uur.

import type { Cent } from './geld'
import { geldendeBlokken, minutenBinnen, type WerktijdRegels } from './werktijden'

export const STANDAARD_BONUS: Cent = 1000
export const STANDAARD_DUUR = 60

export interface Tarief {
  /** YYYY-MM-DD */
  geldigVanaf: string
  uurloon: Cent | null
  bonusPerUur: Cent
  /** Werkgeverslasten in basispunten (2500 = 25%); 0 = niet meenemen. */
  lastenBp: number
  /** Overige vaste personeelskosten per maand (bijvoorbeeld reiskosten). */
  extraPerMaand: Cent
}

/** Het tarief dat op een dag gold, of null als er toen nog niets was ingesteld. */
export function tariefOp(tarieven: readonly Tarief[], dag: string): Tarief | null {
  let beste: Tarief | null = null
  for (const t of tarieven) if (t.geldigVanaf <= dag && (!beste || t.geldigVanaf > beste.geldigVanaf)) beste = t
  return beste
}

export interface SessieUur {
  persoonId: string
  vestiging: string | null
  datum: string
  /** "HH:MM", of null als de tijd niet is ingevuld. */
  start: string | null
  duurMin: number
}

export interface SessieKosten {
  persoonId: string
  vestiging: string | null
  datum: string
  minutenBinnen: number
  minutenBuiten: number
  /** Geen tijd ingevuld: alleen de bonus is zeker, het loon niet. */
  tijdOnbekend: boolean
  /** Geen tarief voor deze dag: niets te berekenen (wordt als ontbrekend gemeld). */
  tariefOntbreekt: boolean
  /** Uurloon buiten werktijd zonder ingevuld uurloon. */
  uurloonOntbreekt: boolean
  bonus: Cent
  loon: Cent
  lasten: Cent
}

function rond(n: number): number {
  return Math.round(n)
}

export function kostenVanSessie(s: SessieUur, tarieven: readonly Tarief[], regels: WerktijdRegels): SessieKosten {
  const t = tariefOp(tarieven, s.datum)
  const duur = s.duurMin > 0 ? s.duurMin : STANDAARD_DUUR
  const basis = { persoonId: s.persoonId, vestiging: s.vestiging, datum: s.datum }
  if (!t) return { ...basis, minutenBinnen: 0, minutenBuiten: 0, tijdOnbekend: s.start === null, tariefOntbreekt: true, uurloonOntbreekt: false, bonus: 0, loon: 0, lasten: 0 }
  const binnen = s.start === null ? duur : minutenBinnen(geldendeBlokken(regels, s.persoonId, s.vestiging), s.datum, s.start, duur)
  const buiten = s.start === null ? 0 : duur - binnen
  const bonus = rond((t.bonusPerUur * duur) / 60)
  const loon = t.uurloon === null ? 0 : rond((t.uurloon * buiten) / 60)
  const lasten = rond(((bonus + loon) * t.lastenBp) / 10000)
  return {
    ...basis,
    minutenBinnen: binnen,
    minutenBuiten: buiten,
    tijdOnbekend: s.start === null,
    tariefOntbreekt: false,
    uurloonOntbreekt: buiten > 0 && t.uurloon === null,
    bonus,
    loon,
    lasten,
  }
}

/** Vaste extra personeelskosten per maand, volgens het tarief dat op de eerste van die maand gold. */
export function extraKostenMaand(tarieven: readonly Tarief[], maand: string): { extra: Cent; lasten: Cent } {
  const t = tariefOp(tarieven, `${maand}-01`)
  if (!t || t.extraPerMaand <= 0) return { extra: 0, lasten: 0 }
  return { extra: t.extraPerMaand, lasten: rond((t.extraPerMaand * t.lastenBp) / 10000) }
}

export function leesTarief(ruw: unknown): { ok: true; waarde: Tarief } | { ok: false; fout: string } {
  if (typeof ruw !== 'object' || ruw === null) return { ok: false, fout: 'Ongeldige invoer.' }
  const o = ruw as Record<string, unknown>
  if (typeof o.geldigVanaf !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(o.geldigVanaf)) return { ok: false, fout: 'Kies vanaf welke datum het tarief geldt.' }
  const geheel = (v: unknown, max: number): number | null | undefined => {
    if (v === null || v === undefined || v === '') return null
    const n = Number(v)
    return Number.isInteger(n) && n >= 0 && n <= max ? n : undefined
  }
  const uurloon = geheel(o.uurloon, 100_000)
  const bonus = geheel(o.bonusPerUur, 100_000)
  const lasten = geheel(o.lastenBp, 10_000)
  const extra = geheel(o.extraPerMaand, 10_000_000)
  if (uurloon === undefined) return { ok: false, fout: 'Uurloon: vul een bedrag in tussen 0 en 1000 euro, of laat het leeg.' }
  if (bonus === undefined || bonus === null) return { ok: false, fout: 'Bonus per PT-uur: vul een bedrag in tussen 0 en 1000 euro.' }
  if (lasten === undefined) return { ok: false, fout: 'Werkgeverslasten: kies een percentage van 0 tot 100.' }
  if (extra === undefined) return { ok: false, fout: 'Overige kosten per maand: vul een geldig bedrag in.' }
  return { ok: true, waarde: { geldigVanaf: o.geldigVanaf, uurloon, bonusPerUur: bonus, lastenBp: lasten ?? 0, extraPerMaand: extra ?? 0 } }
}
