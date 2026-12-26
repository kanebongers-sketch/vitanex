// ─── Fit Factory PT — deadline voor uren doorgeven (SERVER-ONLY) ────────────
// Tabel pt_uren_deadlines (migratie 516). Kane stelt de deadline per periode in;
// zonder eigen keuze geldt de 16e (standaardDeadline).

import type { SupabaseClient } from '@supabase/supabase-js'
import { standaardDeadline, type Periode } from './uren'

export interface Deadline {
  datum: string
  /** True = door Kane ingesteld, false = de standaard (16e). */
  eigen: boolean
}

/** De deadline van een periode; bij een leesfout de standaard. */
export async function haalDeadline(admin: SupabaseClient, userId: string, p: Periode): Promise<Deadline> {
  const { data, error } = await admin.from('pt_uren_deadlines').select('deadline').eq('user_id', userId).eq('periode_van', p.van).maybeSingle()
  if (error) console.error('[pt-uren] deadline lezen mislukt', error.code)
  const datum = (data as { deadline: string } | null)?.deadline
  return datum ? { datum, eigen: true } : { datum: standaardDeadline(p), eigen: false }
}

/** Zet de deadline van een periode (gecontroleerd met leesDeadline). */
export async function zetDeadline(admin: SupabaseClient, userId: string, periodeVan: string, datum: string): Promise<boolean> {
  const { error } = await admin
    .from('pt_uren_deadlines')
    .upsert({ user_id: userId, periode_van: periodeVan, deadline: datum, bijgewerkt_op: new Date().toISOString() }, { onConflict: 'user_id,periode_van' })
  if (error) console.error('[pt-uren] deadline opslaan mislukt', error.code)
  return !error
}
