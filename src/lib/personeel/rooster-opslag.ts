// ─── Personeelsapp: rooster lezen uit AI Your Gym (SERVER-ONLY) ─────────────
// Leest de medewerkers en diensten van Fit Factory (sportschool-id =
// LIFEOS_USER_ID) uit de tabellen van Club. Alleen lezen; elke query filtert
// op de sportschool.

import type { SupabaseClient } from '@supabase/supabase-js'
import { isKleur, standaardKleur } from '@/lib/club/personeel/typen'
import { isDatum, normaliseerTijd } from '@/lib/club/rooster/tijd'
import type { DagNotitie, RoosterMedewerker, WeekDienst } from './rooster'
import { vestigingVanClubSlug } from './vestigingen'

const MAX = 2000

export interface RoosterGegevens {
  medewerkers: RoosterMedewerker[]
  diensten: WeekDienst[]
  notities: DagNotitie[]
}

type Rij = Record<string, unknown>

function medewerkerUit(r: Rij, i: number): RoosterMedewerker | null {
  if (typeof r.id !== 'string' || typeof r.naam !== 'string') return null
  return { id: r.id, naam: r.naam, kleur: isKleur(r.kleur) ? r.kleur : standaardKleur(i), demo: r.demo === true }
}

function dienstUit(r: Rij): WeekDienst | null {
  const vestiging = typeof r.vestiging === 'string' ? vestigingVanClubSlug(r.vestiging) : null
  const begin = normaliseerTijd(r.begin)
  const eind = normaliseerTijd(r.eind)
  if (typeof r.id !== 'string' || !vestiging || !isDatum(r.datum) || !begin || !eind) return null
  return {
    id: r.id,
    vestiging,
    datum: r.datum,
    begin,
    eind,
    medewerkerId: typeof r.medewerker_id === 'string' ? r.medewerker_id : null,
    status: r.status === 'ziek' || r.status === 'geruild' ? r.status : 'gepland',
    uursoort: r.uursoort === 'ziek' || r.uursoort === 'verlof' ? r.uursoort : 'werk',
    notitie: typeof r.notitie === 'string' && r.notitie.trim() !== '' ? r.notitie : null,
    demo: r.demo === true,
  }
}

function notitieUit(r: Rij): DagNotitie | null {
  const vestiging = typeof r.vestiging === 'string' ? vestigingVanClubSlug(r.vestiging) : null
  if (typeof r.id !== 'string' || !vestiging || !isDatum(r.datum) || typeof r.tekst !== 'string' || r.tekst.trim() === '') return null
  return {
    id: r.id,
    vestiging,
    datum: r.datum,
    van: normaliseerTijd(r.van),
    tot: normaliseerTijd(r.tot),
    soort: r.soort === 'geen_afspraken' ? 'geen_afspraken' : 'mededeling',
    medewerkerId: typeof r.medewerker_id === 'string' ? r.medewerker_id : null,
    tekst: r.tekst,
  }
}

/** Medewerkers, diensten en notities van `van` tot (niet met) `tot`. Null = lezen mislukt. */
export async function haalRooster(admin: SupabaseClient, userId: string, van: string, tot: string): Promise<RoosterGegevens | null> {
  const [m, d, n] = await Promise.all([
    admin.from('club_medewerkers').select('id, naam, kleur, demo').eq('user_id', userId).eq('actief', true).order('naam').limit(MAX),
    admin
      .from('club_diensten')
      .select('id, vestiging, datum, begin, eind, medewerker_id, status, uursoort, notitie, demo')
      .eq('user_id', userId)
      .gte('datum', van)
      .lt('datum', tot)
      .order('datum')
      .order('begin')
      .limit(MAX),
    admin
      .from('club_rooster_notities')
      .select('id, vestiging, datum, van, tot, soort, medewerker_id, tekst')
      .eq('user_id', userId)
      .gte('datum', van)
      .lt('datum', tot)
      .order('datum')
      .limit(MAX),
  ])
  if (m.error || d.error) return null
  const rijen = (x: unknown): Rij[] => (Array.isArray(x) ? (x as Rij[]) : [])
  return {
    medewerkers: rijen(m.data).flatMap((r, i) => medewerkerUit(r, i) ?? []),
    diensten: rijen(d.data).flatMap((r) => dienstUit(r) ?? []),
    // Notities zijn een extra laag: niet leesbaar = een rooster zonder notities.
    notities: n.error ? [] : rijen(n.data).flatMap((r) => notitieUit(r) ?? []),
  }
}
