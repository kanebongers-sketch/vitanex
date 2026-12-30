// ─── Personeelsapp, wijzigen: gedeelde bouwstenen (SERVER-ONLY) ─────────────

import type { SupabaseClient } from '@supabase/supabase-js'
import type { Sessie } from '../afscherming'
import type { Uitkomst } from '../invoer'

export interface Context {
  admin: SupabaseClient
  userId: string
  /** Wie het is en bij welke clubs die hoort; de poort controleert elke actie. */
  sessie: Sessie
  /** Wie de actie doet, voor het logboek. */
  door: string
}

export type Antwoord = Uitkomst<Record<string, unknown>>

export const ok = (w: Record<string, unknown> = {}): Antwoord => ({ ok: true, waarde: w })
export const nee = (fout: string): Antwoord => ({ ok: false, fout })
export const MISLUKT = 'Opslaan is niet gelukt. Probeer het opnieuw.'

export type Handler = (c: Context, b: Record<string, unknown>) => Promise<Antwoord>

export function nu(): string {
  return new Date().toISOString()
}

/** Bestaat deze medewerker (actief) bij deze eigenaar? */
export async function medewerkerBestaat(c: Context, id: string | null): Promise<boolean> {
  if (id === null) return true
  const { data } = await c.admin.from('pa_medewerkers').select('id').eq('user_id', c.userId).eq('id', id).eq('actief', true).maybeSingle()
  return data !== null
}
