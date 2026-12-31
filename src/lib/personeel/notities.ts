// ─── Personeelsapp: notities per club (PUUR) ────────────────────────────────
// Opdracht Kane 29-12-2026: "een evernote in elke club". Elke vestiging heeft
// een eigen notitieboek, en PT is een extra plek voor de personal trainers.

import { VESTIGINGEN, VESTIGING_LABEL } from './vestigingen'
import type { Laag } from './lagen'
import type { Uitkomst } from './invoer'
import { nlDelen, plusDagen } from './tijd'

export const PLEKKEN = [...VESTIGINGEN, 'pt'] as const
export type Plek = (typeof PLEKKEN)[number]

export const PLEK_LABEL: Record<Plek, string> = { ...VESTIGING_LABEL, pt: 'Personal training' }

export function isPlek(v: unknown): v is Plek {
  return typeof v === 'string' && (PLEKKEN as readonly string[]).includes(v)
}

export interface Notitie {
  id: string
  plek: Plek
  titel: string
  inhoud: string
  vastgezet: boolean
  door: string | null
  bijgewerktOp: string
}

/** Verwijderen mag alleen wie het notitieboek beheert. */
export function magVerwijderen(laag: Laag): boolean {
  return laag === 'regio' || laag === 'clubmanager'
}

/** Vastgezet bovenaan, daarna het laatst bijgewerkt. */
export function sorteer(lijst: readonly Notitie[]): Notitie[] {
  return [...lijst].sort((a, b) => Number(b.vastgezet) - Number(a.vastgezet) || b.bijgewerktOp.localeCompare(a.bijgewerktOp))
}

export interface NotitieGroep { kop: string; notities: Notitie[] }

/** De lijst in groepjes zoals Notities van Apple; de volgorde van `lijst` blijft. */
export function groepeer(lijst: readonly Notitie[], nu: Date): NotitieGroep[] {
  const vandaag = nlDelen(nu).datum
  const week = plusDagen(vandaag, -7)
  const kop = (n: Notitie): string => {
    if (n.vastgezet) return 'Vastgezet'
    const moment = new Date(n.bijgewerktOp)
    const dag = Number.isNaN(moment.getTime()) ? '' : nlDelen(moment).datum
    return dag >= vandaag ? 'Vandaag' : dag >= week ? 'Afgelopen 7 dagen' : 'Eerder'
  }
  return ['Vastgezet', 'Vandaag', 'Afgelopen 7 dagen', 'Eerder']
    .map((k) => ({ kop: k, notities: lijst.filter((n) => kop(n) === k) }))
    .filter((g) => g.notities.length > 0)
}

/** Zoeken in titel en tekst, hoofdletters maken niet uit; elk woord moet erin staan. */
export function zoek<T extends Pick<Notitie, 'titel' | 'inhoud'>>(lijst: readonly T[], vraag: string): T[] {
  const woorden = vraag.toLowerCase().split(/\s+/).filter(Boolean)
  if (woorden.length === 0) return [...lijst]
  return lijst.filter((n) => {
    const tekst = `${n.titel}\n${n.inhoud}`.toLowerCase()
    return woorden.every((w) => tekst.includes(w))
  })
}

/** Eerste regels van de tekst als voorbeeld in de lijst. */
export function voorbeeld(inhoud: string, max = 160): string {
  const vlak = inhoud.replace(/\s+/g, ' ').trim()
  return vlak.length > max ? `${vlak.slice(0, max - 1).trimEnd()}…` : vlak
}

// ── Een open vel (opdracht Kane 31-12-2026: "zoals notes op apple") ──────────
// Op het scherm is een notitie een doorlopende tekst; de eerste regel is de
// titel. Is die regel te lang voor een titel, dan staat er een ingekorte titel
// en blijft de hele tekst in `inhoud`. Er gaat dus nooit tekst verloren.

const MAX_TITEL = 140
export const MAX_VEL = 20_000
export const NET_GEWIJZIGD = 'Iemand anders heeft deze notitie net gewijzigd. Jouw tekst staat hier nog.'
export const NOTITIE_WEG = 'Deze notitie bestaat niet meer.'

/** De tekst op het vel, zoals je hem typt. */
export function naarVel(n: Pick<Notitie, 'titel' | 'inhoud'>): string {
  if (n.titel.endsWith('…') && n.inhoud.startsWith(n.titel.slice(0, -1))) return n.inhoud
  return n.inhoud ? `${n.titel}\n${n.inhoud}` : n.titel
}

/** Het vel op het scherm: de eerste regel (groot) en alles eronder. */
export function splitsVel(tekst: string): { titel: string; rest: string } {
  const eind = tekst.indexOf('\n')
  return eind < 0 ? { titel: tekst, rest: '' } : { titel: tekst.slice(0, eind), rest: tekst.slice(eind + 1) }
}

/** Terug naar een tekst. Zonder tekst eronder komt er geen lege regel bij. */
export function plakVel(titel: string, rest: string): string {
  return rest === '' ? titel : `${titel}\n${rest}`
}

/** Titel en inhoud uit het vel; null = er staat nog niets. */
export function uitVel(vel: string): { titel: string; inhoud: string } | null {
  const tekst = vel.replace(/\r\n/g, '\n').replace(/^(?:[^\S\n]*\n)+/, '').trimEnd()
  if (!tekst.trim()) return null
  const eind = tekst.indexOf('\n')
  const regel = (eind < 0 ? tekst : tekst.slice(0, eind)).trim()
  if (regel.length <= MAX_TITEL) return { titel: regel, inhoud: eind < 0 ? '' : tekst.slice(eind + 1) }
  // Nooit een halve emoji achterlaten: die weigert de database.
  const kort = regel.slice(0, MAX_TITEL - 1).replace(/[\uD800-\uDBFF]$/, '').trimEnd()
  return { titel: `${kort}…`, inhoud: tekst.trimStart() }
}

export interface NotitieInvoer {
  plek: Plek
  titel: string
  inhoud: string
  vastgezet: boolean
}

export function leesNotitieInvoer(v: Record<string, unknown>): Uitkomst<NotitieInvoer> {
  if (!isPlek(v.plek)) return { ok: false, fout: 'Kies een plek.' }
  const titel = typeof v.titel === 'string' ? v.titel.trim() : ''
  if (!titel) return { ok: false, fout: 'Geef de notitie een titel.' }
  if (titel.length > MAX_TITEL) return { ok: false, fout: 'De titel is te lang (hooguit 140 tekens).' }
  const inhoud = typeof v.inhoud === 'string' ? v.inhoud.replace(/\r\n/g, '\n').trimEnd() : ''
  if (inhoud.length > MAX_VEL) return { ok: false, fout: 'De notitie is te lang.' }
  return { ok: true, waarde: { plek: v.plek, titel, inhoud, vastgezet: v.vastgezet === true } }
}
