// ─── Personeelsapp: het menu per laag (PUUR) ────────────────────────────────
// Op de telefoon staan de tabs die een laag elke dag gebruikt vast onderin; de
// rest staat onder Meer. Vanaf tablet staat dezelfde rij bovenaan. Wat een laag
// niet ziet (`zietOnderdeel`) komt nergens in het menu.

import { ONDERDEEL, onderdelenVan, zietOnderdeel, type Laag, type Onderdeel } from './lagen'

/** Een menupunt: een onderdeel, of null voor Vandaag. */
export type MenuPunt = Onderdeel | null

export interface Menu {
  vast: MenuPunt[]
  meer: MenuPunt[]
}

const VAST: Record<Laag, readonly MenuPunt[]> = {
  regio: [null, 'rooster', 'taken', 'clubzaken'],
  clubmanager: [null, 'rooster', 'taken', 'uren'],
  trainer: [null, 'rooster', 'taken', 'uren'],
  clubcomputer: [null, 'taken', 'rooster', 'notities', 'smartcom'],
}

/** Korte namen, zodat een tab ook op een smalle telefoon op een regel past. */
const KORT: Partial<Record<Onderdeel, string>> = { taken: 'Taken', pt: 'PT' }

export function menuLabel(punt: MenuPunt): string {
  return punt === null ? 'Vandaag' : KORT[punt] ?? ONDERDEEL[punt].titel
}

/** De volledige naam, voor in het paneel Meer waar wel plek is. */
export function menuTitel(punt: MenuPunt): string {
  return punt === null ? 'Vandaag' : ONDERDEEL[punt].titel
}

export function menuVan(laag: Laag): Menu {
  const vast = VAST[laag].filter((p) => p === null || zietOnderdeel(laag, p))
  return { vast, meer: onderdelenVan(laag).filter((o) => !vast.includes(o)) }
}
