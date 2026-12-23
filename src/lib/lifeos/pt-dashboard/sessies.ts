// ─── Fit Factory PT — sessies per week (PUUR) ───────────────────────────────
// Per klant per sessie: gegeven, op tijd afgezegd, binnen 24 uur afgezegd of
// no-show (besluit Kane 23-12-2026). Volgens de voorwaarden telt afzeggen
// binnen 24 uur als gebruikte sessie, een no-show ook. Per week van maandag tot
// en met zondag: hoeveel het abonnement belooft, hoeveel er gebruikt zijn en
// hoeveel er nog openstaan. Opslag: pt_sessies (migratie 506).

import { ABONNEMENT, isLopend, plusDagen, type PtKlant } from './abonnementen'
import { isBevrorenOp } from './bevriezen'

export const SESSIE_UITKOMSTEN = ['gegeven', 'afgezegd', 'laat_afgezegd', 'no_show'] as const
export type SessieUitkomst = (typeof SESSIE_UITKOMSTEN)[number]

export const SESSIE_LABEL: Record<SessieUitkomst, string> = {
  gegeven: 'Gegeven',
  afgezegd: 'Op tijd afgezegd',
  laat_afgezegd: 'Binnen 24 uur afgezegd',
  no_show: 'No-show',
}

/** Telt als gebruikte sessie van het abonnement. */
export function teltAlsSessie(u: SessieUitkomst): boolean {
  return u !== 'afgezegd'
}

export interface Sessie {
  id: string
  klantId: string
  /** YYYY-MM-DD */
  datum: string
  uitkomst: SessieUitkomst
  /** "HH:MM", of null als de tijd niet is ingevuld (nodig voor de werktijden in PT Financials). */
  begintijd: string | null
  /** Duur in minuten (standaard 60). */
  duurMin: number
}

/** Hoe ver terug een sessie nog in te vullen is. */
export const MAX_DAGEN_TERUG = 60

export function isSessieUitkomst(v: unknown): v is SessieUitkomst {
  return typeof v === 'string' && (SESSIE_UITKOMSTEN as readonly string[]).includes(v)
}

const DAG = /^\d{4}-\d{2}-\d{2}$/

export const DUREN = [30, 45, 60, 75, 90] as const
const TIJD = /^([01]\d|2[0-3]):[0-5]\d$/

export function leesSessieInvoer(body: unknown, vandaag: string): { ok: true; waarde: Pick<Sessie, 'datum' | 'uitkomst' | 'begintijd' | 'duurMin'> } | { ok: false; fout: string } {
  if (typeof body !== 'object' || body === null) return { ok: false, fout: 'Ongeldige invoer.' }
  const o = body as Record<string, unknown>
  if (typeof o.datum !== 'string' || !DAG.test(o.datum) || Number.isNaN(Date.parse(`${o.datum}T12:00:00Z`))) return { ok: false, fout: 'Kies de datum.' }
  if (o.datum > vandaag) return { ok: false, fout: 'Een sessie kan niet in de toekomst liggen.' }
  if (o.datum < plusDagen(vandaag, -MAX_DAGEN_TERUG)) return { ok: false, fout: `Een sessie kan tot ${MAX_DAGEN_TERUG} dagen terug.` }
  if (!isSessieUitkomst(o.uitkomst)) return { ok: false, fout: 'Kies wat er met de sessie gebeurde.' }
  const begintijd = o.begintijd === undefined || o.begintijd === null || o.begintijd === '' ? null : o.begintijd
  if (begintijd !== null && (typeof begintijd !== 'string' || !TIJD.test(begintijd))) return { ok: false, fout: 'Vul een geldige begintijd in.' }
  const duur = o.duurMin === undefined || o.duurMin === null || o.duurMin === '' ? 60 : Number(o.duurMin)
  if (!Number.isInteger(duur) || duur < 15 || duur > 240) return { ok: false, fout: 'Kies een duur tussen 15 en 240 minuten.' }
  return { ok: true, waarde: { datum: o.datum, uitkomst: o.uitkomst, begintijd, duurMin: duur } }
}

export function leesSessie(v: unknown): Sessie | null {
  if (typeof v !== 'object' || v === null) return null
  const o = v as Record<string, unknown>
  if (typeof o.id !== 'string' || typeof o.klantId !== 'string' || typeof o.datum !== 'string' || !DAG.test(o.datum) || !isSessieUitkomst(o.uitkomst)) return null
  return { id: o.id, klantId: o.klantId, datum: o.datum, uitkomst: o.uitkomst, begintijd: typeof o.begintijd === 'string' ? o.begintijd : null, duurMin: typeof o.duurMin === 'number' ? o.duurMin : 60 }
}

/** De maandag (YYYY-MM-DD) van de week van een dag. */
export function maandagVanDag(dag: string): string {
  const weekdag = (new Date(`${dag}T12:00:00Z`).getUTCDay() + 6) % 7
  return plusDagen(dag, -weekdag)
}

export interface WeekStand {
  /** Sessies volgens het abonnement deze week (0 als de klant niet loopt of de hele week bevroren is). */
  verwacht: number
  gebruikt: number
  afgezegd: number
  open: number
  sessies: Sessie[]
}

/** Loopt de klant ergens in deze week, en is hij niet de hele week bevroren? */
function traintInWeek(k: PtKlant, maandag: string): boolean {
  for (let i = 0; i < 7; i++) {
    const dag = plusDagen(maandag, i)
    if (isLopend(k, dag) && !isBevrorenOp(k, dag)) return true
  }
  return false
}

export function weekStand(k: PtKlant, sessies: readonly Sessie[], maandag: string): WeekStand {
  const zondag = plusDagen(maandag, 6)
  const deze = sessies.filter((s) => s.klantId === k.id && s.datum >= maandag && s.datum <= zondag).sort((a, b) => a.datum.localeCompare(b.datum))
  const verwacht = traintInWeek(k, maandag) ? ABONNEMENT[k.abonnement].sessiesPerWeek : 0
  const gebruikt = deze.filter((s) => teltAlsSessie(s.uitkomst)).length
  const afgezegd = deze.length - gebruikt
  return { verwacht, gebruikt, afgezegd, open: Math.max(0, verwacht - gebruikt), sessies: deze }
}

export interface SessieRij {
  klant: PtKlant
  stand: WeekStand
}

/** Alle klanten die deze week trainen (of al een sessie hebben), met nog open sessies bovenaan. */
export function sessiesWeek(klanten: readonly PtKlant[], sessies: readonly Sessie[], vandaag: string): { maandag: string; rijen: SessieRij[]; open: number; gebruikt: number } {
  const maandag = maandagVanDag(vandaag)
  const rijen = klanten
    .map((klant) => ({ klant, stand: weekStand(klant, sessies, maandag) }))
    .filter((r) => r.stand.verwacht > 0 || r.stand.sessies.length > 0)
    .sort((a, b) => b.stand.open - a.stand.open || a.klant.naam.localeCompare(b.klant.naam, 'nl'))
  return {
    maandag,
    rijen,
    open: rijen.reduce((n, r) => n + r.stand.open, 0),
    gebruikt: rijen.reduce((n, r) => n + r.stand.gebruikt, 0),
  }
}
