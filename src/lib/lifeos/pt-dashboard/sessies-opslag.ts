// ─── Fit Factory PT — sessies in de database (SERVER-ONLY) ──────────────────
// pt_sessies (migratie 506). Elke query filtert op de LifeOS-gebruiker en de
// trainer; toevoegen en verwijderen alleen bij een eigen klant (`metKlant`).

import type { SupabaseClient } from '@supabase/supabase-js'
import type { LeadLink } from '@/lib/lifeos/leads/links'
import { metKlant, type DossierUitkomst } from './dossier-opslag'
import { isSessieUitkomst, type Sessie } from './sessies'

const KOLOMMEN = 'id, klant_id, datum, uitkomst, begintijd, duur_min'
/** Rem: zoveel sessies per klant per dag (een dubbele tik mag geen rommel maken). */
const MAX_PER_DAG = 3

interface Rij {
  id: string
  klant_id: string
  datum: string
  uitkomst: string
  begintijd: string | null
  duur_min: number | null
}

function vanRij(r: Rij): Sessie | null {
  return isSessieUitkomst(r.uitkomst) ? { id: r.id, klantId: r.klant_id, datum: r.datum, uitkomst: r.uitkomst, begintijd: r.begintijd, duurMin: r.duur_min ?? 60 } : null
}

type Wie = Pick<LeadLink, 'userId' | 'persoonId'>

/** Sessies van deze klanten vanaf een dag; null bij een leesfout. */
export async function haalSessies(admin: SupabaseClient, link: Wie, klantIds: readonly string[], vanaf: string): Promise<Sessie[] | null> {
  if (klantIds.length === 0) return []
  const { data, error } = await admin
    .from('pt_sessies')
    .select(KOLOMMEN)
    .eq('user_id', link.userId)
    .eq('persoon_id', link.persoonId)
    .in('klant_id', [...klantIds])
    .gte('datum', vanaf)
    .order('datum')
  if (error) return null
  return ((data ?? []) as Rij[]).map(vanRij).filter((s): s is Sessie => s !== null)
}

export async function voegSessieToe(admin: SupabaseClient, link: LeadLink, klantId: string, s: Pick<Sessie, 'datum' | 'uitkomst' | 'begintijd' | 'duurMin'>): Promise<DossierUitkomst<Sessie>> {
  return metKlant(admin, link, klantId, async () => {
    const { count, error: telFout } = await admin
      .from('pt_sessies')
      .select('id', { count: 'exact', head: true })
      .eq('user_id', link.userId)
      .eq('klant_id', klantId)
      .eq('datum', s.datum)
    if (telFout) return { ok: false, reden: 'db' }
    if ((count ?? 0) >= MAX_PER_DAG) return { ok: false, reden: 'te_veel' }
    const { data, error } = await admin
      .from('pt_sessies')
      .insert({ user_id: link.userId, persoon_id: link.persoonId, klant_id: klantId, datum: s.datum, uitkomst: s.uitkomst, begintijd: s.begintijd, duur_min: s.duurMin })
      .select(KOLOMMEN)
      .single()
    const uit = !error && data ? vanRij(data as Rij) : null
    return uit ? { ok: true, waarde: uit } : { ok: false, reden: 'db' }
  })
}

export async function verwijderSessie(admin: SupabaseClient, link: LeadLink, klantId: string, sessieId: string): Promise<DossierUitkomst<null>> {
  return metKlant(admin, link, klantId, async () => {
    const { data, error } = await admin
      .from('pt_sessies')
      .delete()
      .eq('id', sessieId)
      .eq('klant_id', klantId)
      .eq('user_id', link.userId)
      .eq('persoon_id', link.persoonId)
      .select('id')
    if (error) return { ok: false, reden: 'db' }
    return Array.isArray(data) && data.length === 1 ? { ok: true, waarde: null } : { ok: false, reden: 'niet_gevonden' }
  })
}
