// ─── Personeelsapp: het rooster filteren op persoon (PUUR) ──────────────────
// Alleen een kijkfilter op wat iemand al mag zien (`zichtbaar` in rooster.ts).

import { isOpen, type WeekDienst } from './rooster'

/** Filterkeuze voor diensten waar nog niemand op staat. */
export const OPEN = 'open'
/** Ids van medewerkers en eventueel `OPEN`; leeg = iedereen. */
export type RoosterFilter = readonly string[]

/** Uit het adres (`toon=id,id`): alleen wie in dit rooster te kiezen is. */
export function leesFilter(ruw: unknown, kiesbaar: readonly string[]): RoosterFilter {
  if (typeof ruw !== 'string') return []
  const gevraagd = new Set(ruw.split(','))
  return [...kiesbaar, OPEN].filter((id) => gevraagd.has(id))
}

export function wisselFilter(filter: RoosterFilter, id: string): RoosterFilter {
  return filter.includes(id) ? filter.filter((x) => x !== id) : [...filter, id]
}

export function filterDiensten<T extends WeekDienst>(diensten: readonly T[], filter: RoosterFilter): T[] {
  return filter.length === 0 ? [...diensten] : diensten.filter((d) => filter.includes(isOpen(d) ? OPEN : d.medewerkerId ?? ''))
}
