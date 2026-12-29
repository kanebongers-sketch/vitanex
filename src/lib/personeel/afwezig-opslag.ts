// ─── Personeelsapp: ziek en verlof lezen (SERVER-ONLY) ──────────────────────

import type { SupabaseClient } from '@supabase/supabase-js'
import { afwezigheidUit, type Afwezigheid } from './afwezig'
import { plusDagen } from './tijd'

/** Meldingen die vanaf 90 dagen terug nog liepen of later beginnen. Null = mislukt. */
export async function haalAfwezigheid(admin: SupabaseClient, userId: string, vandaag: string): Promise<Afwezigheid[] | null> {
  const vanaf = plusDagen(vandaag, -90)
  const { data, error } = await admin.from('pa_afwezigheid')
    .select('id, medewerker_id, soort, van, tot, status, opmerking, behandeld_door')
    .eq('user_id', userId).or(`tot.is.null,tot.gte.${vanaf}`).order('van', { ascending: false }).limit(500)
  if (error) return null
  return (data ?? []).flatMap((r) => afwezigheidUit(r as Record<string, unknown>) ?? [])
}
