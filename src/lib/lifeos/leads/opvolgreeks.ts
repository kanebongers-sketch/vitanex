// ─── Fit Factory PT — opvolgreeks bij geen gehoor (PUUR) ────────────────────
// Besluit Kane 26-12-2026. De meeste verkopen vragen vijf of meer pogingen, terwijl
// er vaak na een of twee wordt gestopt. Daarom plant "Geen gehoor" vanzelf de
// volgende poging: na de 1e over 1 dag, dan 2, 4 en 7 dagen (dag 0, 1, 3, 7 en 14).
// Na de 5e poging zonder gehoor stelt de app voor de lead af te sluiten met de
// reden "Geen reactie". De reeks telt de laatste contactmomenten op rij die met
// GEEN_GEHOOR beginnen; elk ander contact (gesproken, appje terug) start opnieuw.

import type { Lead } from './leads'

export const GEEN_GEHOOR = 'Gebeld, geen gehoor'
export const MAX_POGINGEN_REEKS = 5
/** Dagen tot de volgende poging na poging 1, 2, 3 en 4. */
export const WACHT_NA_POGING = [1, 2, 4, 7] as const

/** Hoeveel keer op rij er geen gehoor was (de nieuwste contactmomenten eerst). */
export function pogingenZonderGehoor(l: Pick<Lead, 'logboek'>): number {
  let n = 0
  for (const m of l.logboek ?? []) {
    if (!m.tekst.startsWith(GEEN_GEHOOR)) break
    n++
  }
  return n
}

export type VolgendePoging =
  | { soort: 'opnieuw'; poging: number; wachtDagen: number }
  | { soort: 'afsluiten'; poging: number }

/** Wat de knop "Geen gehoor" nu doet: opnieuw plannen, of (de 5e keer) afsluiten. */
export function volgendePoging(l: Pick<Lead, 'logboek'>): VolgendePoging {
  const poging = pogingenZonderGehoor(l) + 1
  if (poging >= MAX_POGINGEN_REEKS) return { soort: 'afsluiten', poging }
  return { soort: 'opnieuw', poging, wachtDagen: WACHT_NA_POGING[poging - 1] }
}

export function wachtTekst(dagen: number): string {
  return dagen === 1 ? 'morgen' : dagen === 7 ? 'over een week' : `over ${dagen} dagen`
}
