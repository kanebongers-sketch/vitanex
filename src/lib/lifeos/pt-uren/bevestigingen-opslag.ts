// ─── Fit Factory PT — bevestigde uren (SERVER-ONLY) ─────────────────────────
// Tabel pt_uren_bevestigingen (migratie 514): per PT'er en periode het moment van
// bevestigen en de stand van toen. Een PT'er schrijft alleen de eigen rij.

import type { SupabaseClient } from '@supabase/supabase-js'

export interface Bevestiging {
  persoonId: string
  periodeVan: string
  ptMinuten: number
  aantalAfspraken: number
  bevestigdOp: string
}

interface Rij {
  persoon_id: string
  periode_van: string
  pt_minuten: number
  aantal_afspraken: number
  bevestigd_op: string
}

/** De bevestigingen van deze periode, per PT'er. Null = lezen mislukt. */
export async function haalBevestigingen(admin: SupabaseClient, userId: string, periodeVan: string): Promise<Map<string, Bevestiging> | null> {
  const { data, error } = await admin
    .from('pt_uren_bevestigingen')
    .select('persoon_id, periode_van, pt_minuten, aantal_afspraken, bevestigd_op')
    .eq('user_id', userId)
    .eq('periode_van', periodeVan)
  if (error) {
    console.error('[pt-uren] bevestigingen lezen mislukt', error.code)
    return null
  }
  return new Map(
    ((data ?? []) as Rij[]).map((r) => [
      r.persoon_id,
      { persoonId: r.persoon_id, periodeVan: r.periode_van, ptMinuten: r.pt_minuten, aantalAfspraken: r.aantal_afspraken, bevestigdOp: r.bevestigd_op },
    ]),
  )
}

/** Bevestigt (of bevestigt opnieuw) de uren van een PT'er voor een periode. */
export async function bevestigUren(
  admin: SupabaseClient,
  userId: string,
  persoonId: string,
  periodeVan: string,
  ptMinuten: number,
  aantalAfspraken: number,
): Promise<boolean> {
  const { error } = await admin.from('pt_uren_bevestigingen').upsert(
    { user_id: userId, persoon_id: persoonId, periode_van: periodeVan, pt_minuten: ptMinuten, aantal_afspraken: aantalAfspraken, bevestigd_op: new Date().toISOString() },
    { onConflict: 'persoon_id,periode_van' },
  )
  if (error) console.error('[pt-uren] bevestigen mislukt', error.code)
  return !error
}
