// ─── Personeelsapp: het menu per laag (PUUR) ────────────────────────────────
// Op de telefoon staan de tabs die een laag elke dag gebruikt vast onderin; de
// rest staat onder Meer. Vanaf tablet staat dezelfde rij bovenaan. Wat een laag
// niet ziet (`zietOnderdeel`) komt nergens in het menu.

import { staatUit, type UitPerClub } from './instellingen'
import { ONDERDEEL, onderdelenVan, zietOnderdeel, type Laag, type Onderdeel } from './lagen'
import type { Vestiging } from './vestigingen'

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
  clubcomputer: [null, 'taken', 'rooster', 'lessen'],
}

/** Korte namen, zodat een tab ook op een smalle telefoon op een regel past. */
const KORT: Partial<Record<Onderdeel, string>> = { taken: 'Taken', pt: 'PT', lessen: 'Lessen' }

export function menuLabel(punt: MenuPunt): string {
  return punt === null ? 'Vandaag' : KORT[punt] ?? ONDERDEEL[punt].titel
}

/** De volledige naam, voor in het paneel Meer waar wel plek is. */
export function menuTitel(punt: MenuPunt): string {
  return punt === null ? 'Vandaag' : ONDERDEEL[punt].titel
}

/** Wat de club heeft uitgezet valt weg; de vrije plek onderin gaat naar het volgende onderdeel. */
export function menuVan(laag: Laag, club: Vestiging | null = null, uit?: UitPerClub, pt = false): Menu {
  const aan = (p: MenuPunt) => !staatUit(uit, club, p)
  const vast = VAST[laag].filter((p) => (p === null || zietOnderdeel(laag, p, pt)) && aan(p))
  const rest = onderdelenVan(laag, pt).filter((o) => !vast.includes(o) && aan(o))
  const erbij = rest.filter((o) => menuLabel(o).length <= 9).slice(0, VAST[laag].length - vast.length)
  return { vast: [...vast, ...erbij], meer: rest.filter((o) => !erbij.includes(o)) }
}
