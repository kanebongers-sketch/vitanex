// ─── Personeelsapp: instellingen per club (PUUR) ────────────────────────────
// Opdracht Kane 31-12-2026: de clubmanager richt de app van de eigen club zelf
// in en zet onderdelen aan of uit. Uit = weg uit het menu en van Vandaag, voor
// iedereen in die club; de gegevens blijven bewaard. Dit is een voorkeur, geen
// recht: wie wat mag staat in `lagen.ts` en `poort.ts`.

import type { Onderdeel } from './lagen'
import { isVestiging, type Vestiging } from './vestigingen'

/** Wat een club zelf aan en uit zet. Uren staat er niet bij: die heeft de loonadministratie nodig. */
export const SCHAKELBAAR = ['rooster', 'taken', 'lessen', 'clubinfo', 'notities', 'smartcom', 'pt', 'clubzaken'] as const satisfies readonly Onderdeel[]
export type Schakelbaar = (typeof SCHAKELBAAR)[number]

export function isSchakelbaar(v: unknown): v is Schakelbaar {
  return typeof v === 'string' && (SCHAKELBAAR as readonly string[]).includes(v)
}

export type UitPerClub = Partial<Record<Vestiging, readonly Schakelbaar[]>>

export function leesUit(rijen: readonly { vestiging?: unknown; onderdelen_uit?: unknown }[]): UitPerClub {
  return Object.fromEntries(rijen.flatMap((r) => (
    isVestiging(r.vestiging) && Array.isArray(r.onderdelen_uit) ? [[r.vestiging, SCHAKELBAAR.filter((o) => (r.onderdelen_uit as unknown[]).includes(o))]] : []
  )))
}

/** Staat dit uit in deze club? Zonder club (het overzicht van alle clubs) staat alles aan. */
export function staatUit(uit: UitPerClub | undefined, club: Vestiging | null, onderdeel: unknown): boolean {
  return club !== null && isSchakelbaar(onderdeel) && (uit?.[club]?.includes(onderdeel) ?? false)
}

/** De nieuwe lijst na een vinkje; altijd in vaste volgorde en zonder dubbelen. */
export function schakel(nu: readonly Schakelbaar[], onderdeel: Schakelbaar, aan: boolean): Schakelbaar[] {
  return SCHAKELBAAR.filter((o) => (o === onderdeel ? !aan : nu.includes(o)))
}
