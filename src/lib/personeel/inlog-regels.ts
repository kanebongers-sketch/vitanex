// ─── Personeelsapp: regels voor het inloggen (PUUR) ─────────────────────────
// Medewerkers loggen in met hun e-mailadres, een clubcomputer met de naam van
// de club. Een eenmalige link kiest het eerste of een nieuw wachtwoord.

import type { Sessie } from './afscherming'
import { MEDEWERKER_LAGEN, type MedewerkerLaag } from './invoer'
import type { Laag } from './lagen'
import { leesEmail } from '@/lib/lifeos/leads/maillink-regels'
import { isVestiging, type Vestiging } from './vestigingen'

export type AccountSoort = 'medewerker' | 'clubcomputer'
export type LinkSoort = 'eerste' | 'vergeten'

const DAG_MS = 86_400_000

/** Hoe lang iemand ingelogd blijft: hooguit `max`, en korter als het toestel `stil` is. */
export const SESSIE_BELEID: Record<AccountSoort, { maxMs: number; stilMs: number }> = {
  medewerker: { maxMs: 30 * DAG_MS, stilMs: 14 * DAG_MS },
  clubcomputer: { maxMs: 180 * DAG_MS, stilMs: 30 * DAG_MS },
}
/** Hooguit een keer per uur "laatst gebruikt" bijwerken. */
export const AANRAAK_MS = 3_600_000

export const LINK_GELDIG_MS: Record<LinkSoort, number> = { eerste: 7 * DAG_MS, vergeten: 3_600_000 }
export const MAX_LINKS_PER_UUR = 3

export type Inlognaam = { soort: 'medewerker'; email: string } | { soort: 'clubcomputer'; vestiging: Vestiging }

export function leesInlognaam(v: unknown): Inlognaam | null {
  if (typeof v !== 'string') return null
  const naam = v.trim().toLowerCase()
  if (isVestiging(naam)) return { soort: 'clubcomputer', vestiging: naam }
  const email = leesEmail(naam)
  return email ? { soort: 'medewerker', email } : null
}

const LAAG_VAN: Record<MedewerkerLaag, Laag> = { eigenaar: 'regio', clubmanager: 'clubmanager', trainer: 'trainer', pt: 'trainer' }

/** De sessie van een medewerker, uit de rij in de database. Onbekende functie = geen toegang. */
export function sessieVanMedewerker(r: { id: string; laag: unknown; vestigingen: unknown; pt_link_id?: unknown }): Sessie | null {
  const laag = MEDEWERKER_LAGEN.find((l) => l === r.laag)
  if (!laag) return null
  return {
    id: r.id,
    laag: LAAG_VAN[laag],
    vestigingen: Array.isArray(r.vestigingen) ? r.vestigingen.filter(isVestiging) : [],
    pt: laag === 'pt' || typeof r.pt_link_id === 'string',
  }
}

/** Is een sessie nog geldig op dit moment? */
export function sessieLeeft(soort: AccountSoort, verlooptOp: string, laatstGebruiktOp: string, nu: Date): boolean {
  return new Date(verlooptOp).getTime() > nu.getTime() && nu.getTime() - new Date(laatstGebruiktOp).getTime() < SESSIE_BELEID[soort].stilMs
}
