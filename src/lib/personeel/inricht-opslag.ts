// ─── Personeelsapp: inrichten lezen (SERVER-ONLY) ───────────────────────────
// Vestigingsgegevens (pa_vestigingen, migratie 520), het team en de taken per
// vestiging voor de eigen intake. Elke query filtert op de eigenaar.

import type { SupabaseClient } from '@supabase/supabase-js'
import { leesWeek, type VestigingGegevens } from './inrichten'
import { TAAK_SOORTEN, type TaakSoort } from './invoer'
import { haalTeam, type Medewerker } from './rooster-opslag'
import { isVestiging, type Vestiging } from './vestigingen'

export interface InrichtTaak {
  id: string
  vestiging: Vestiging
  titel: string
  soort: TaakSoort
  dagen: number[]
  minPerWeek: number | null
  indienNodig: boolean
}

export interface Inrichting {
  vestigingen: VestigingGegevens[]
  team: Medewerker[]
  taken: InrichtTaak[]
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

function taakUit(r: Rij): InrichtTaak | null {
  if (typeof r.id !== 'string' || !isVestiging(r.vestiging) || typeof r.titel !== 'string') return null
  return {
    id: r.id, vestiging: r.vestiging, titel: r.titel,
    soort: (TAAK_SOORTEN as readonly string[]).includes(String(r.soort)) ? (r.soort as TaakSoort) : 'dagelijks',
    dagen: Array.isArray(r.dagen) ? r.dagen.map(Number).filter((d) => d >= 1 && d <= 7) : [],
    minPerWeek: typeof r.min_per_week === 'number' ? r.min_per_week : null,
    indienNodig: r.indien_nodig === true,
  }
}

/** Alles voor de intake. Null = lezen mislukt (nooit een halve stand tonen). */
export async function haalInrichting(admin: SupabaseClient, userId: string): Promise<Inrichting | null> {
  const [v, team, t] = await Promise.all([
    admin.from('pa_vestigingen').select('vestiging, adres, telefoon, email, openingstijden, bemand, gecontroleerd_op').eq('user_id', userId),
    haalTeam(admin, userId),
    admin.from('pa_taken').select('id, vestiging, titel, soort, dagen, min_per_week, indien_nodig').eq('user_id', userId).eq('actief', true).order('volgorde').limit(3000),
  ])
  if (v.error || t.error || !team) return null
  return {
    vestigingen: rijen(v.data).flatMap((r) => vestigingUit(r) ?? []),
    team,
    taken: rijen(t.data).flatMap((r) => taakUit(r) ?? []),
  }
}
