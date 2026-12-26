// ─── Fit Factory PT — binnen of buiten dienst per afspraak (SERVER-ONLY) ────
// Tabel pt_uren_dienst (migratie 515). Een PT'er schrijft alleen de eigen keuzes,
// en alleen voor afspraken die de server zelf in de agenda bij die PT'er vond.

import type { SupabaseClient } from '@supabase/supabase-js'
import { isDienst, type Dienst } from './uren'

/** De keuzes van een PT'er in een periode (afspraak-id naar dienst). Null = lezen mislukt. */
export async function haalDienst(admin: SupabaseClient, userId: string, persoonId: string, periodeVan: string): Promise<Map<string, Dienst> | null> {
  const { data, error } = await admin
    .from('pt_uren_dienst')
    .select('afspraak_id, dienst')
    .eq('user_id', userId)
    .eq('persoon_id', persoonId)
    .eq('periode_van', periodeVan)
  if (error) {
    console.error('[pt-uren] dienst lezen mislukt', error.code)
    return null
  }
  const uit = new Map<string, Dienst>()
  for (const r of (data ?? []) as { afspraak_id: string; dienst: unknown }[]) if (isDienst(r.dienst)) uit.set(r.afspraak_id, r.dienst)
  return uit
}

/** Zet de keuze voor een of meer afspraken (de ids zijn door de server gecontroleerd). */
export async function zetDienst(
  admin: SupabaseClient,
  userId: string,
  persoonId: string,
  periodeVan: string,
  afspraakIds: readonly string[],
  dienst: Dienst,
): Promise<boolean> {
  if (afspraakIds.length === 0) return true
  const nu = new Date().toISOString()
  const { error } = await admin.from('pt_uren_dienst').upsert(
    afspraakIds.map((id) => ({ user_id: userId, persoon_id: persoonId, periode_van: periodeVan, afspraak_id: id, dienst, bijgewerkt_op: nu })),
    { onConflict: 'persoon_id,afspraak_id' },
  )
  if (error) console.error('[pt-uren] dienst opslaan mislukt', error.code)
  return !error
}
