// ─── Personeelsapp: inrichten lezen (SERVER-ONLY) ───────────────────────────
// Vestigingsgegevens (pa_vestigingen, migratie 520), het team en de taken per
// vestiging voor de eigen intake. Elke query filtert op de eigenaar.

import type { SupabaseClient } from '@supabase/supabase-js'
import { leesWeek, type VestigingGegevens } from './inrichten'
import { haalTeam, type Medewerker } from './rooster-opslag'
import type { Taak } from './taken'
import { haalTaken } from './taken-opslag'
import { isVestiging } from './vestigingen'

export interface Inrichting {
  vestigingen: VestigingGegevens[]
  team: Medewerker[]
  taken: Taak[]
}

type Rij = Record<string, unknown>
const rijen = (x: unknown): Rij[] => (Array.isArray(x) ? (x as Rij[]) : [])
const tekst = (v: unknown): string | null => (typeof v === 'string' && v.trim() !== '' ? v : null)

function vestigingUit(r: Rij): VestigingGegevens | null {
  if (!isVestiging(r.vestiging)) return null
  return {
    vestiging: r.vestiging, adres: tekst(r.adres), telefoon: tekst(r.telefoon), email: tekst(r.email),
    openingstijden: leesWeek(r.openingstijden), bemand: leesWeek(r.bemand), gecontroleerdOp: tekst(r.gecontroleerd_op),
  }
}

/** Alles voor de intake. Null = lezen mislukt (nooit een halve stand tonen). */
export async function haalInrichting(admin: SupabaseClient, userId: string): Promise<Inrichting | null> {
  const [v, team, taken] = await Promise.all([
    admin.from('pa_vestigingen').select('vestiging, adres, telefoon, email, openingstijden, bemand, gecontroleerd_op').eq('user_id', userId),
    haalTeam(admin, userId),
    haalTaken(admin, userId, null),
  ])
  if (v.error || !team || !taken) return null
  return { vestigingen: rijen(v.data).flatMap((r) => vestigingUit(r) ?? []), team, taken }
}
