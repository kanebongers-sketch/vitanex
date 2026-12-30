// ─── Personeelsapp: rooster lezen (SERVER-ONLY) ─────────────────────────────
// Eigen gegevens van de personeelsapp (pa_*, migratie 518), los van AI Your
// Gym. Elke query filtert op de eigenaar (user_id).

import type { SupabaseClient } from '@supabase/supabase-js'
import { isKleur, standaardKleur } from '@/lib/personeel/kleuren'
import { isDatum, normaliseerTijd } from '@/lib/personeel/tijd'
import type { DagNotitie, RoosterMedewerker, WeekDienst } from './rooster'
import { isVestiging, type Vestiging } from './vestigingen'
import { MEDEWERKER_LAGEN, type MedewerkerLaag } from './invoer'

const MAX = 3000

export interface RoosterGegevens {
  medewerkers: Medewerker[]
  diensten: WeekDienst[]
  notities: DagNotitie[]
}

type Rij = Record<string, unknown>

const rijen = (x: unknown): Rij[] => (Array.isArray(x) ? (x as Rij[]) : [])
const tekstOfNull = (v: unknown): string | null => (typeof v === 'string' && v.trim() !== '' ? v : null)

export interface Medewerker extends RoosterMedewerker {
  email: string | null
  telefoon: string | null
  laag: MedewerkerLaag
  vestigingen: Vestiging[]
  contracturen: number | null
  actief: boolean
  /** Heeft een account in de PT-app (overgenomen in migratie 523). */
  ptApp: boolean
}

export function medewerkerUit(r: Rij, i: number): Medewerker | null {
  if (typeof r.id !== 'string' || typeof r.naam !== 'string') return null
  const laag = (MEDEWERKER_LAGEN as readonly string[]).includes(String(r.laag)) ? (r.laag as MedewerkerLaag) : 'trainer'
  return {
    id: r.id,
    naam: r.naam,
    kleur: isKleur(r.kleur) ? r.kleur : standaardKleur(i),
    demo: false,
    email: tekstOfNull(r.email),
    telefoon: tekstOfNull(r.telefoon),
    laag,
    vestigingen: Array.isArray(r.vestigingen) ? r.vestigingen.filter(isVestiging) : [],
    contracturen: r.contracturen === null || r.contracturen === undefined ? null : Number(r.contracturen),
    actief: r.actief !== false,
    ptApp: typeof r.pt_link_id === 'string',
  }
}

export interface UrenDienst extends WeekDienst {
  gewerktBegin: string | null
  gewerktEind: string | null
  pauzeMin: number
  uurStatus: 'gepland' | 'doorgegeven' | 'goedgekeurd' | 'verwerkt'
  urenOpmerking: string | null
  goedgekeurdDoor: string | null
}

const UUR_STATUS = ['gepland', 'doorgegeven', 'goedgekeurd', 'verwerkt'] as const

export function dienstUit(r: Rij): UrenDienst | null {
  const begin = normaliseerTijd(r.begin)
  const eind = normaliseerTijd(r.eind)
  if (typeof r.id !== 'string' || !isVestiging(r.vestiging) || !isDatum(r.datum) || !begin || !eind) return null
  const soort = r.soort === 'ziek' || r.soort === 'verlof' ? r.soort : 'werk'
  return {
    id: r.id,
    vestiging: r.vestiging,
    datum: r.datum,
    begin,
    eind,
    medewerkerId: typeof r.medewerker_id === 'string' ? r.medewerker_id : null,
    status: soort === 'ziek' ? 'ziek' : 'gepland',
    uursoort: soort,
    notitie: tekstOfNull(r.notitie),
    demo: false,
    gewerktBegin: normaliseerTijd(r.gewerkt_begin),
    gewerktEind: normaliseerTijd(r.gewerkt_eind),
    pauzeMin: typeof r.pauze_min === 'number' ? r.pauze_min : 0,
    uurStatus: (UUR_STATUS as readonly string[]).includes(String(r.uur_status)) ? (r.uur_status as UrenDienst['uurStatus']) : 'gepland',
    urenOpmerking: tekstOfNull(r.uren_opmerking),
    goedgekeurdDoor: tekstOfNull(r.goedgekeurd_door),
  }
}

export function notitieUit(r: Rij): DagNotitie | null {
  if (typeof r.id !== 'string' || !isVestiging(r.vestiging) || !isDatum(r.datum) || typeof r.tekst !== 'string' || r.tekst.trim() === '') return null
  return {
    id: r.id,
    vestiging: r.vestiging,
    datum: r.datum,
    van: normaliseerTijd(r.van),
    tot: normaliseerTijd(r.tot),
    soort: r.soort === 'geen_afspraken' ? 'geen_afspraken' : 'mededeling',
    medewerkerId: typeof r.medewerker_id === 'string' ? r.medewerker_id : null,
    tekst: r.tekst,
  }
}

const DIENST_KOLOMMEN = 'id, vestiging, datum, begin, eind, medewerker_id, soort, notitie, gewerkt_begin, gewerkt_eind, pauze_min, uur_status, uren_opmerking, goedgekeurd_door'

/** Het hele team (ook uit dienst als `ookOud`), op naam. Null = lezen mislukt. */
export async function haalTeam(admin: SupabaseClient, userId: string, ookOud = false): Promise<Medewerker[] | null> {
  let q = admin.from('pa_medewerkers').select('id, naam, email, telefoon, laag, vestigingen, kleur, contracturen, actief, pt_link_id').eq('user_id', userId)
  if (!ookOud) q = q.eq('actief', true)
  const { data, error } = await q.order('naam').limit(MAX)
  if (error) return null
  return rijen(data).flatMap((r, i) => medewerkerUit(r, i) ?? [])
}

/** Diensten van `van` tot (niet met) `tot`, eventueel van een vestiging. */
export async function haalDiensten(admin: SupabaseClient, userId: string, van: string, tot: string, vestiging?: Vestiging | null): Promise<UrenDienst[] | null> {
  let q = admin.from('pa_diensten').select(DIENST_KOLOMMEN).eq('user_id', userId).gte('datum', van).lt('datum', tot)
  if (vestiging) q = q.eq('vestiging', vestiging)
  const { data, error } = await q.order('datum').order('begin').limit(MAX)
  if (error) return null
  return rijen(data).flatMap((r) => dienstUit(r) ?? [])
}

/** Medewerkers, diensten en notities van `van` tot (niet met) `tot`, eventueel van een vestiging. Null = lezen mislukt. */
export async function haalRooster(admin: SupabaseClient, userId: string, van: string, tot: string, vestiging: Vestiging | null = null): Promise<RoosterGegevens | null> {
  let notities = admin.from('pa_rooster_notities').select('id, vestiging, datum, van, tot, soort, medewerker_id, tekst')
    .eq('user_id', userId).gte('datum', van).lt('datum', tot)
  if (vestiging) notities = notities.eq('vestiging', vestiging)
  const [m, d, n] = await Promise.all([
    haalTeam(admin, userId),
    haalDiensten(admin, userId, van, tot, vestiging),
    notities.order('datum').limit(MAX),
  ])
  if (!m || !d) return null
  return { medewerkers: m, diensten: d, notities: n.error ? [] : rijen(n.data).flatMap((r) => notitieUit(r) ?? []) }
}

export interface Ruil {
  id: string
  dienstId: string
  van: string
  naar: string | null
  status: 'open' | 'overgenomen'
  opmerking: string | null
}

/** Lopende ruilverzoeken (open of overgenomen, nog niet beslist). */
export async function haalRuilen(admin: SupabaseClient, userId: string): Promise<Ruil[]> {
  const { data } = await admin.from('pa_ruilverzoeken').select('id, dienst_id, van_medewerker, naar_medewerker, status, opmerking')
    .eq('user_id', userId).in('status', ['open', 'overgenomen']).order('aangemaakt_op').limit(500)
  return rijen(data).flatMap((r) => typeof r.id === 'string' && typeof r.dienst_id === 'string' && typeof r.van_medewerker === 'string'
    ? [{ id: r.id, dienstId: r.dienst_id, van: r.van_medewerker, naar: typeof r.naar_medewerker === 'string' ? r.naar_medewerker : null, status: r.status === 'overgenomen' ? 'overgenomen' as const : 'open' as const, opmerking: tekstOfNull(r.opmerking) }]
    : [])
}
