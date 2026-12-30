// ─── Personeelsapp: rooster lezen (SERVER-ONLY) ─────────────────────────────
// Eigen gegevens van de personeelsapp (pa_*, migratie 518), los van AI Your
// Gym. Elke query filtert op de eigenaar (user_id).

import type { SupabaseClient } from '@supabase/supabase-js'
import { alleRijen } from '@/lib/personeel/alle-rijen'
import { isKleur, standaardKleur } from '@/lib/personeel/kleuren'
import { isDatum, normaliseerTijd } from '@/lib/personeel/tijd'
import type { DagNotitie, RoosterMedewerker, WeekDienst } from './rooster'
import { isVestiging, type Vestiging } from './vestigingen'
import { MEDEWERKER_LAGEN, type MedewerkerLaag } from './invoer'

export interface RoosterGegevens {
  medewerkers: Medewerker[]
  diensten: UrenDienst[]
  notities: DagNotitie[]
}

type Rij = Record<string, unknown>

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

export const DIENST_KOLOMMEN = 'id, vestiging, datum, begin, eind, medewerker_id, soort, notitie, gewerkt_begin, gewerkt_eind, pauze_min, uur_status, uren_opmerking, goedgekeurd_door'

/** Een vestiging, een lijst (de eigen clubs van iemand) of null = alle. */
export type Waar = Vestiging | readonly Vestiging[] | null

const lijstVan = (w: Waar | undefined): readonly Vestiging[] | null => (w === null || w === undefined ? null : typeof w === 'string' ? [w] : w)

/** Het hele team (ook uit dienst als `ookOud`), op naam. Null = lezen mislukt. */
export async function haalTeam(admin: SupabaseClient, userId: string, ookOud = false): Promise<Medewerker[] | null> {
  const gelezen = await alleRijen<Rij>((van, tot) => {
    const q = admin.from('pa_medewerkers').select('id, naam, email, telefoon, laag, vestigingen, kleur, contracturen, actief, pt_link_id').eq('user_id', userId)
    return (ookOud ? q : q.eq('actief', true)).order('naam').order('id').range(van, tot)
  })
  return gelezen?.flatMap((r, i) => medewerkerUit(r, i) ?? []) ?? null
}

/** Diensten van `van` tot (niet met) `tot`, eventueel van een of meer vestigingen. */
export async function haalDiensten(admin: SupabaseClient, userId: string, van: string, tot: string, waar?: Waar): Promise<UrenDienst[] | null> {
  const clubs = lijstVan(waar)
  const gelezen = await alleRijen<Rij>((a, b) => {
    const q = admin.from('pa_diensten').select(DIENST_KOLOMMEN).eq('user_id', userId).gte('datum', van).lt('datum', tot)
    return (clubs ? q.in('vestiging', clubs) : q).order('datum').order('begin').order('id').range(a, b)
  })
  return gelezen?.flatMap((r) => dienstUit(r) ?? []) ?? null
}

/** De diensten van een medewerker in elke club, van `van` tot (niet met) `tot`. */
export async function haalDienstenVan(admin: SupabaseClient, userId: string, medewerkerId: string, van: string, tot: string): Promise<UrenDienst[] | null> {
  const gelezen = await alleRijen<Rij>((a, b) => admin.from('pa_diensten').select(DIENST_KOLOMMEN)
    .eq('user_id', userId).eq('medewerker_id', medewerkerId).gte('datum', van).lt('datum', tot).order('datum').order('begin').order('id').range(a, b))
  return gelezen?.flatMap((r) => dienstUit(r) ?? []) ?? null
}

/**
 * Medewerkers, diensten en notities van `van` tot (niet met) `tot`. Met `ookOud`
 * ook wie uit dienst is, voor de namen bij oude diensten. Null = lezen mislukt.
 */
export async function haalRooster(admin: SupabaseClient, userId: string, van: string, tot: string, waar: Waar = null, ookOud = false): Promise<RoosterGegevens | null> {
  const clubs = lijstVan(waar)
  const [m, d, n] = await Promise.all([
    haalTeam(admin, userId, ookOud),
    haalDiensten(admin, userId, van, tot, waar),
    alleRijen<Rij>((a, b) => {
      const q = admin.from('pa_rooster_notities').select('id, vestiging, datum, van, tot, soort, medewerker_id, tekst')
        .eq('user_id', userId).gte('datum', van).lt('datum', tot)
      return (clubs ? q.in('vestiging', clubs) : q).order('datum').order('id').range(a, b)
    }),
  ])
  if (!m || !d || !n) return null
  return { medewerkers: m, diensten: d, notities: n.flatMap((r) => notitieUit(r) ?? []) }
}
