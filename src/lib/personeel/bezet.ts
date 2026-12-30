// ─── Personeelsapp: is iemand al bezet (SERVER-ONLY) ────────────────────────
// Voor plannen, oppakken, ruilen en week kopiëren: staat iemand dan al ergens
// ingepland (in welke club ook) of is die ziek of met verlof. De uitkomst zegt
// nooit waar of hoe laat die andere dienst is: dat is van een andere club.

import type { SupabaseClient } from '@supabase/supabase-js'
import { afwezigheidUit, isAfwezigOp, type Afwezigheid } from './afwezig'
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

export interface Bezetting {
  afwezig: readonly Afwezigheid[]
  diensten: readonly Blok[]
}

export type Bezet = 'afwezig' | 'overlap'

/** De database geeft hoogstens dit aantal rijen; precies zoveel betekent dat er iets kan missen. */
const GRENS = 1000

type Rij = Record<string, unknown>

function blokUit(r: Rij): Blok | null {
  const begin = normaliseerTijd(r.begin)
  const eind = normaliseerTijd(r.eind)
  if (typeof r.id !== 'string' || typeof r.medewerker_id !== 'string' || typeof r.datum !== 'string' || !begin || !eind) return null
  return { id: r.id, medewerkerId: r.medewerker_id, datum: r.datum, begin, eind }
}

/** Waarom deze persoon dan niet kan, of null als het past. */
export function bezetDoor(wens: Blok, b: Bezetting): Bezet | null {
  if (b.afwezig.some((a) => a.medewerkerId === wens.medewerkerId && isAfwezigOp(a, wens.datum))) return 'afwezig'
  const botst = b.diensten.some((d) => d.medewerkerId === wens.medewerkerId && d.datum === wens.datum && (d.id === null || d.id !== wens.id) && overlapt(d, wens))
  return botst ? 'overlap' : null
}

/** Afwezigheid en diensten (alle clubs) van deze mensen op deze dagen. Null = lezen mislukt. */
export async function haalBezetting(admin: SupabaseClient, userId: string, mensen: readonly string[], dagen: readonly string[]): Promise<Bezetting | null> {
  const wie = [...new Set(mensen)]
  const datums = [...new Set(dagen)].sort()
  if (wie.length === 0 || datums.length === 0) return { afwezig: [], diensten: [] }
  const afwezigheid = () => admin.from('pa_afwezigheid').select('id, medewerker_id, soort, van, tot, status').eq('user_id', userId).in('medewerker_id', wie)
  const [metEind, zonderEind, diensten] = await Promise.all([
    afwezigheid().gte('tot', datums[0]).limit(GRENS),
    // Zonder einddatum kan alleen een ziekmelding die nog loopt.
    afwezigheid().eq('status', 'gemeld').limit(GRENS),
    admin.from('pa_diensten').select('id, medewerker_id, datum, begin, eind').eq('user_id', userId).in('medewerker_id', wie).in('datum', datums).limit(GRENS),
  ])
  for (const x of [metEind, zonderEind, diensten]) if (x.error || !x.data || x.data.length >= GRENS) return null
  return {
    afwezig: [...(metEind.data as Rij[]), ...(zonderEind.data as Rij[])].flatMap((r) => afwezigheidUit(r) ?? []),
    diensten: (diensten.data as Rij[]).flatMap((r) => blokUit(r) ?? []),
  }
}

/** De melding voor wie plant, zonder iets over de andere club te zeggen. */
export function bezetTekst(waarom: Bezet, datum: string): string {
  return waarom === 'afwezig'
    ? `Kan niet op ${dagDatum(datum)}: ziek gemeld of met verlof. Kies iemand anders of laat de dienst open.`
    : `Kan niet op ${dagDatum(datum)}: deze medewerker heeft dan al een dienst die hiermee overlapt.`
}
