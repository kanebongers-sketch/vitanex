// ─── Personeelsapp: welke club hoort bij dit adres (PUUR) ───────────────────
// De club staat in het adres en wordt hier gecontroleerd tegen de sessie. Een
// club waar iemand niet bij hoort is een 404, nooit stilletjes een andere.

import { begrens, zichtbarePlekken, zichtbareVestigingen, type Sessie } from './afscherming'
import type { Als } from './lagen'
import type { Plek } from './notities'
import { appPad, isPerClub, oudeClub, restVraag, type Pagina, type Zoek } from './paden'
import { isVestiging, type Vestiging } from './vestigingen'

/** De testlocatie (besluit Kane 29-12-2026): hier horen de testsessies onder de regio bij. */
export const TESTLOCATIE: Vestiging = 'someren'

/** "Bekijk als" van Kane: een nagebootste sessie die bij de testlocatie hoort. */
export function testSessie(als: Als): Sessie {
  const laag = als === 'pt' ? 'trainer' : als
  return { laag, vestigingen: laag === 'regio' ? [] : [TESTLOCATIE], pt: als === 'pt', test: true }
}

export type ClubKeuze =
  | { soort: 'open'; club: Plek | null }
  | { soort: 'door'; naar: string }
  | { soort: 'weg' }

/** `segment` is de club uit het adres; undefined = het adres zonder club. */
export function kiesClub(s: Sessie, pagina: Pagina, segment: string | undefined, zoek: Zoek): ClubKeuze {
  if (!isPerClub(pagina)) return segment === undefined ? { soort: 'open', club: null } : { soort: 'weg' }
  if (segment !== undefined) {
    const mag: readonly Plek[] = pagina === 'notities' ? zichtbarePlekken(s) : zichtbareVestigingen(s)
    const club = mag.find((p) => p === segment)
    return club ? { soort: 'open', club } : { soort: 'weg' }
  }
  const oud = oudeClub(zoek)
  if (oud) return { soort: 'door', naar: appPad(pagina, oud, restVraag(zoek)) }
  if (pagina === 'notities' && s.laag === 'regio') return { soort: 'door', naar: appPad('notities', 'pt', restVraag(zoek)) }
  const eigen = begrens(s, null)
  if (eigen === 'geweigerd') return { soort: 'weg' }
  return eigen === null ? { soort: 'open', club: null } : { soort: 'door', naar: appPad(pagina, eigen, restVraag(zoek)) }
}

/** De club voor de links in het menu: de club van nu als die mag, anders de eigen (regio: het overzicht). */
export function menuClub(s: Sessie, club: Plek | null): Vestiging | null {
  const mag = zichtbareVestigingen(s)
  if (isVestiging(club) && mag.includes(club)) return club
  return s.laag === 'regio' ? null : (mag[0] ?? null)
}

/** Het notitieboek voor de knop in het menu: dat van de club, anders PT; null = geen boek, geen knop. */
export function menuBoek(s: Sessie, club: Plek | null): Plek | null {
  const mag = zichtbarePlekken(s)
  return mag.find((p) => p === menuClub(s, club)) ?? (mag.includes('pt') ? 'pt' : null)
}
