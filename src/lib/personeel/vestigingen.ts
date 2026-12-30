// ─── Personeelsapp Fit Factory: de 8 vestigingen (PUUR) ─────────────────────
// Testomgeving (opdracht Kane 29-12-2026). In de personeelsapp zijn Eindhoven
// Boschdijk en Eindhoven Tongelre twee vestigingen (eigen rooster, eigen
// poetsrooster); de PT-app houdt ze samen als club `eindhoven` (migratie 503).

import type { Club } from '@/lib/lifeos/pt-dashboard/clubs'

export const VESTIGINGEN = ['budel', 'bergeijk', 'someren', 'boschdijk', 'tongelre', 'eersel', 'oisterwijk', 'bladel'] as const
export type Vestiging = (typeof VESTIGINGEN)[number]

export const VESTIGING_LABEL: Record<Vestiging, string> = {
  budel: 'Budel',
  bergeijk: 'Bergeijk',
  someren: 'Someren',
  boschdijk: 'Eindhoven Boschdijk',
  tongelre: 'Eindhoven Tongelre',
  eersel: 'Eersel',
  oisterwijk: 'Oisterwijk',
  bladel: 'Bladel',
}

/**
 * Eersel is de premium vestiging (besluit Kane 29-12-2026): met horeca en
 * daardoor eigen openingstijden (maandag tot en met donderdag 07:00
 * tot 23:00, vrijdag 07:00 tot 22:00, zaterdag 08:00 tot 16:00, zondag 08:00
 * tot 14:00). De andere zeven zijn basic; taken zijn overal gelijk.
 */
export const PREMIUM: readonly Vestiging[] = ['eersel']

export function isPremium(v: Vestiging): boolean {
  return PREMIUM.includes(v)
}

/** De club in de PT-app waar deze vestiging onder valt. */
export const PT_CLUB: Record<Vestiging, Club> = {
  budel: 'budel',
  bergeijk: 'bergeijk',
  someren: 'someren',
  boschdijk: 'eindhoven',
  tongelre: 'eindhoven',
  eersel: 'eersel',
  oisterwijk: 'oisterwijk',
  bladel: 'bladel',
}

export function isVestiging(v: unknown): v is Vestiging {
  return typeof v === 'string' && (VESTIGINGEN as readonly string[]).includes(v)
}

/** De vestigingen van een PT-club (Eindhoven geeft er twee). */
export function vestigingenVanClub(club: Club): Vestiging[] {
  return VESTIGINGEN.filter((v) => PT_CLUB[v] === club)
}

/** De sleutel van de vestiging in AI Your Gym (`club_vestigingen.vestiging`). */
export const CLUB_SLUG: Record<Vestiging, string> = {
  budel: 'budel',
  bergeijk: 'bergeijk',
  someren: 'someren',
  boschdijk: 'eindhoven_boschdijk',
  tongelre: 'eindhoven_tongelre',
  eersel: 'eersel',
  oisterwijk: 'oisterwijk',
  bladel: 'bladel',
}

/** Andersom: de sleutel uit AI Your Gym naar de vestiging hier; onbekend = null. */
export function vestigingVanClubSlug(slug: string): Vestiging | null {
  return VESTIGINGEN.find((v) => CLUB_SLUG[v] === slug) ?? null
}

/** `?vestiging=` uit de adresbalk; onbekend of leeg = null (alle). */
export function leesVestiging(v: unknown): Vestiging | null {
  const w = Array.isArray(v) ? v[0] : v
  return isVestiging(w) ? w : null
}
