// ─── Personeelsapp: is iemand al bezet (SERVER-ONLY) ────────────────────────
// Voor plannen, oppakken, ruilen en week kopiëren: staat iemand dan al ergens
// ingepland (in welke club ook)? Ziek en verlof staan in Nmbrs. De uitkomst zegt
// nooit waar of hoe laat die andere dienst is: dat is van een andere club.

import type { SupabaseClient } from '@supabase/supabase-js'
import { overlapt } from './rooster'
import { dagDatum, normaliseerTijd } from './tijd'

export interface Blok {
  /** Leeg bij een dienst die nog niet bestaat. */
  id: string | null
  medewerkerId: string
  datum: string
  begin: string
  eind: string
}

/** De database geeft hoogstens dit aantal rijen; precies zoveel betekent dat er iets kan missen. */
const GRENS = 1000

type Rij = Record<string, unknown>

function blokUit(r: Rij): Blok | null {
  const begin = normaliseerTijd(r.begin)
  const eind = normaliseerTijd(r.eind)
  if (typeof r.id !== 'string' || typeof r.medewerker_id !== 'string' || typeof r.datum !== 'string' || !begin || !eind) return null
  return { id: r.id, medewerkerId: r.medewerker_id, datum: r.datum, begin, eind }
}

/** Staat deze persoon dan al ergens anders ingepland? */
export function isBezet(wens: Blok, diensten: readonly Blok[]): boolean {
  return diensten.some((d) => d.medewerkerId === wens.medewerkerId && d.datum === wens.datum && (d.id === null || d.id !== wens.id) && overlapt(d, wens))
}

/** De diensten (alle clubs) van deze mensen op deze dagen. Null = lezen mislukt. */
export async function haalBezetting(admin: SupabaseClient, userId: string, mensen: readonly string[], dagen: readonly string[]): Promise<Blok[] | null> {
  const wie = [...new Set(mensen)]
  const datums = [...new Set(dagen)].sort()
  if (wie.length === 0 || datums.length === 0) return []
  const { data, error } = await admin.from('pa_diensten').select('id, medewerker_id, datum, begin, eind').eq('user_id', userId).in('medewerker_id', wie).in('datum', datums).limit(GRENS)
  if (error || !data || data.length >= GRENS) return null
  return (data as Rij[]).flatMap((r) => blokUit(r) ?? [])
}

/** De melding voor wie plant, zonder iets over de andere club te zeggen. */
export function bezetTekst(datum: string): string {
  return `Kan niet op ${dagDatum(datum)}: deze medewerker heeft dan al een dienst die hiermee overlapt.`
}
