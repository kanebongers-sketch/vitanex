// ─── PT Financials — afgesloten periodes (PUUR) ─────────────────────────────
// Bij het afsluiten van een maand bewaren we de invoer van die maand zoals hij
// toen was (sessiekosten met de toen geldende tarieven en werktijden,
// transacties met de toen geldende PT-koppeling, kostenposten met de toen
// geldende categorie). Daarna rekent elk scherm voor die maand met deze
// momentopname, niet met de actuele gegevens. Een nieuw uurloon, andere
// werktijden of een verschoven koppeling veranderen een afgesloten maand dus
// nooit. Heropenen (gelogd) maakt de maand weer live.

import { maandenIn } from './periode'
import { bereken, type Invoer, type Resultaat } from './resultaat'

export interface Momentopname {
  versie: 1
  invoer: Invoer
  resultaat: Pick<Resultaat, 'omzet' | 'personeel' | 'totaleKosten' | 'brutowinst' | 'operationeel' | 'netto' | 'btw'>
}

const inMaand = (dag: string, maand: string) => dag.slice(0, 7) === maand

/** Alleen het deel van de invoer dat in deze maand valt. */
export function invoerVanMaand(inv: Invoer, maand: string): Invoer {
  return {
    transacties: inv.transacties.filter((t) => inMaand(t.datum, maand)),
    personeel: inv.personeel.filter((k) => inMaand(k.datum, maand)),
    extra: inv.extra.filter((e) => e.maand === maand),
    kosten: inv.kosten.filter((k) => inMaand(k.datum, maand)),
    vast: inv.vast.filter((v) => v.maand === maand),
  }
}

export function maakMomentopname(inv: Invoer, maand: string): Momentopname {
  const deel = invoerVanMaand(inv, maand)
  const r = bereken(deel, { periode: { van: `${maand}-01`, tot: `${maand}-31` } })
  return { versie: 1, invoer: deel, resultaat: { omzet: r.omzet, personeel: r.personeel, totaleKosten: r.totaleKosten, brutowinst: r.brutowinst, operationeel: r.operationeel, netto: r.netto, btw: r.btw } }
}

export function leesMomentopname(ruw: unknown): Momentopname | null {
  if (typeof ruw !== 'object' || ruw === null) return null
  const o = ruw as Record<string, unknown>
  const inv = o.invoer as Record<string, unknown> | undefined
  if (o.versie !== 1 || !inv || !o.resultaat) return null
  for (const k of ['transacties', 'personeel', 'extra', 'kosten', 'vast']) if (!Array.isArray(inv[k])) return null
  return ruw as Momentopname
}

/** De live invoer, met voor elke afgesloten maand de momentopname in plaats van de actuele gegevens. */
export function metMomentopnamen(live: Invoer, opnamen: ReadonlyMap<string, Momentopname>): Invoer {
  if (opnamen.size === 0) return live
  const dicht = (dag: string) => opnamen.has(dag.slice(0, 7))
  const uit: { -readonly [K in keyof Invoer]: Invoer[K][number][] } = {
    transacties: live.transacties.filter((t) => !dicht(t.datum)),
    personeel: live.personeel.filter((k) => !dicht(k.datum)),
    extra: live.extra.filter((e) => !opnamen.has(e.maand)),
    kosten: live.kosten.filter((k) => !dicht(k.datum)),
    vast: live.vast.filter((v) => !opnamen.has(v.maand)),
  }
  for (const o of opnamen.values()) {
    uit.transacties.push(...o.invoer.transacties)
    uit.personeel.push(...o.invoer.personeel)
    uit.extra.push(...o.invoer.extra)
    uit.kosten.push(...o.invoer.kosten)
    uit.vast.push(...o.invoer.vast)
  }
  return uit
}

/** Alleen een maand die helemaal voorbij is kan dicht. */
export function kanAfsluiten(maand: string, vandaag: string): boolean {
  return /^\d{4}-(0[1-9]|1[0-2])$/.test(maand) && maand < vandaag.slice(0, 7)
}

/** De maanden van een kwartaal (k = 1..4). */
export function maandenVanKwartaal(jaar: number, k: number): string[] {
  const start = (k - 1) * 3 + 1
  return maandenIn({ van: `${jaar}-${String(start).padStart(2, '0')}-01`, tot: `${jaar}-${String(start + 2).padStart(2, '0')}-28` })
}
