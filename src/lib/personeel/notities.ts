// ─── Personeelsapp: notities per club (PUUR) ────────────────────────────────
// Opdracht Kane 29-12-2026: "een evernote in elke club". Elke vestiging heeft
// een eigen notitieboek, en PT is een extra plek voor de personal trainers.

import { VESTIGINGEN, VESTIGING_LABEL, type Vestiging } from './vestigingen'
import type { Laag } from './lagen'
import type { Uitkomst } from './invoer'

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

/**
 * De notitieboeken van een laag. Regio: alles. Clubmanager en clubcomputer:
 * de eigen vestiging. Trainer en PT: de eigen vestiging plus PT.
 */
export function plekkenVan(laag: Laag, eigen: Vestiging): Plek[] {
  if (laag === 'regio') return [...PLEKKEN]
  if (laag === 'trainer') return [eigen, 'pt']
  return [eigen]
}

/** Verwijderen mag alleen wie het notitieboek beheert. */
export function magVerwijderen(laag: Laag): boolean {
  return laag === 'regio' || laag === 'clubmanager'
}

/** Vastgezet bovenaan, daarna het laatst bijgewerkt. */
export function sorteer(lijst: readonly Notitie[]): Notitie[] {
  return [...lijst].sort((a, b) => Number(b.vastgezet) - Number(a.vastgezet) || b.bijgewerktOp.localeCompare(a.bijgewerktOp))
}

/** Zoeken in titel en tekst, hoofdletters maken niet uit; elk woord moet erin staan. */
export function zoek(lijst: readonly Notitie[], vraag: string): Notitie[] {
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
  if (titel.length > 140) return { ok: false, fout: 'De titel is te lang (hooguit 140 tekens).' }
  const inhoud = typeof v.inhoud === 'string' ? v.inhoud.replace(/\r\n/g, '\n').trimEnd() : ''
  if (inhoud.length > 20000) return { ok: false, fout: 'De notitie is te lang.' }
  return { ok: true, waarde: { plek: v.plek, titel, inhoud, vastgezet: v.vastgezet === true } }
}
