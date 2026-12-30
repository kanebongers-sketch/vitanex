// ─── Personeelsapp: ziek en verlof lezen (SERVER-ONLY) ──────────────────────

import type { SupabaseClient } from '@supabase/supabase-js'
import { alleRijen } from './alle-rijen'
import { afwezigheidUit, type Afwezigheid } from './afwezig'
import { plusDagen } from './tijd'

/** Meldingen die vanaf 90 dagen terug nog liepen of later beginnen. Null = mislukt. */
export async function haalAfwezigheid(admin: SupabaseClient, userId: string, vandaag: string): Promise<Afwezigheid[] | null> {
  const vanaf = plusDagen(vandaag, -90)
  const rijen = await alleRijen<Record<string, unknown>>((van, tot) => admin.from('pa_afwezigheid')
    .select('id, medewerker_id, soort, van, tot, status, opmerking, behandeld_door')
    .eq('user_id', userId).or(`tot.is.null,tot.gte.${vanaf}`).order('van', { ascending: false }).order('id').range(van, tot))
  return rijen?.flatMap((r) => afwezigheidUit(r) ?? []) ?? null
}
