// ─── Personeelsapp: afscherming per locatie (PUUR) ──────────────────────────
// Besluit Kane 29-12-2026: "elke locatie staat los van elkaar, de rechten
// moeten duidelijk afgeschermd worden, geen gegevens die ergens rondvliegen".
// Dit is de enige plek die zegt welke locaties iemand mag zien en wijzigen.
// Regel voor de livegang (inloggen per medewerker): elke pagina en elke
// API-actie haalt de sessie op en vraagt hier na; queries filteren in de
// database op deze locaties, nooit pas achteraf in de pagina.

import { VESTIGINGEN, type Vestiging } from './vestigingen'
import type { Laag } from './lagen'
import type { Plek } from './notities'
import { LIVE } from './paden'

export interface Sessie {
  /** De medewerker (pa_medewerkers.id); leeg voor de regiomanager zonder rij. */
  id?: string
  laag: Laag
  /** De vestigingen waar deze persoon bij hoort (uit pa_medewerkers). */
  vestigingen: readonly Vestiging[]
  /** "Bekijk als" van Kane: een nagebootste sessie zonder eigen medewerker. */
  test?: true
  /** Werkt als personal trainer (ziet ook het notitieboek PT). */
  pt: boolean
}

/** De vestigingen die deze sessie mag zien. Regio: alle; de rest: alleen de eigen. */
export function zichtbareVestigingen(s: Sessie): Vestiging[] {
  if (s.laag === 'regio') return [...VESTIGINGEN]
  return VESTIGINGEN.filter((v) => s.vestigingen.includes(v))
}

/**
 * Welke medewerker ben jij? Altijd de eigen sessie. Alleen bij "Bekijk als"
 * (Kane, zonder eigen medewerker) mag het uit een lijst gekozen worden.
 */
export function wieBenJij(s: Sessie, kiesbaar: readonly string[], gevraagd: unknown): string | null {
  if (!s.test) return s.id ?? null
  return kiesbaar.find((id) => id === gevraagd) ?? kiesbaar[0] ?? null
}

/** Mag deze sessie gegevens van deze vestiging zien? */
export function magZien(s: Sessie, v: Vestiging): boolean {
  return zichtbareVestigingen(s).includes(v)
}

/** Mag deze sessie iets van deze vestiging beheren (plannen, goedkeuren, team)? */
export function magBeheren(s: Sessie, v: Vestiging): boolean {
  if (s.laag === 'regio') return true
  return s.laag === 'clubmanager' && s.vestigingen.includes(v)
}

/**
 * De notitieboeken van deze sessie. Het boek van een club is alleen voor de club
 * zelf: de regiomanager en de eigenaren zien het niet (besluit Kane 31-12-2026),
 * ook niet via "Bekijk als" zodra de app live is. Het boek PT is voor PT'ers en regio.
 */
export function zichtbarePlekken(s: Sessie, live = LIVE): Plek[] {
  const clubs: Plek[] = s.laag === 'regio' || (s.test && live) ? [] : zichtbareVestigingen(s)
  return s.laag === 'regio' || (s.laag === 'trainer' && s.pt) ? [...clubs, 'pt'] : clubs
}

/**
 * Een gevraagde vestiging uit de adresbalk of een formulier terugbrengen tot
 * wat mag. Iets anders vragen geeft null (de pagina toont dan een 404), nooit
 * stilletjes de gegevens van een andere locatie.
 */
export function begrens(s: Sessie, gevraagd: Vestiging | null): Vestiging | null | 'geweigerd' {
  if (gevraagd === null) return s.laag === 'regio' ? null : (zichtbareVestigingen(s)[0] ?? 'geweigerd')
  return magZien(s, gevraagd) ? gevraagd : 'geweigerd'
}

/**
 * Mag deze sessie een clubzaak afhandelen? Regio altijd; anders alleen wie
 * voor die soort op de lijst behandelaars staat (opdracht Kane 29-12-2026).
 * Een behandelaar handelt die soort af voor alle vestigingen.
 */
export function magAfhandelen(s: Sessie, behandelaars: readonly string[]): boolean {
  if (s.laag === 'regio') return true
  return s.id !== undefined && behandelaars.includes(s.id)
}
