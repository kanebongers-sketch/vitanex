// ─── Personeelsapp: PT-trajecten lezen uit de PT-app (SERVER-ONLY) ──────────
// Alleen lezen, en alleen de kolommen die de clubmanager mag zien: geen prijs,
// contact, notitie of stopreden. De club wordt in de database gefilterd.

import type { SupabaseClient } from '@supabase/supabase-js'
import type { Club } from '@/lib/lifeos/pt-dashboard/clubs'
import { alleRijen } from './alle-rijen'
import { trajectUit, type Traject } from './trajecten'

type Rij = Record<string, unknown>

/** De niet-gestopte trajecten van deze club (null = alle clubs). Null = lezen mislukt. */
export async function haalTrajecten(admin: SupabaseClient, userId: string, club: Club | null): Promise<Traject[] | null> {
  const rijen = await alleRijen<Rij>((van, tot) => {
    const q = admin.from('pt_klanten')
      .select('id, naam, duo_partner, locatie, abonnement, startdatum, status, opgezegd_op, bevroren_van, bevroren_tot, persoon_id')
      .eq('user_id', userId).in('status', ['actief', 'bevroren', 'opgezegd'])
    return (club ? q.eq('locatie', club) : q).order('naam').order('id').range(van, tot)
  })
  if (!rijen) return null
  const ids = [...new Set(rijen.flatMap((r) => (typeof r.persoon_id === 'string' ? [r.persoon_id] : [])))]
  if (ids.length === 0) return []
  const { data, error } = await admin.from('crm_personen').select('id, naam').eq('user_id', userId).in('id', ids)
  if (error || !data) return null
  const namen = new Map((data as { id: string; naam: string }[]).map((p) => [p.id, p.naam]))
  return rijen.flatMap((r) => trajectUit(r, namen) ?? [])
}
