// ─── Personeelsapp: ruilverzoeken lezen (SERVER-ONLY) ───────────────────────
// Lopende verzoeken met de dienst erbij. Een verzoek telt alleen zolang de
// dienst nog van de aanbieder is, nog moet beginnen en geen uren heeft; anders
// is het vervallen en laten we het niet zien.

import type { SupabaseClient } from '@supabase/supabase-js'
import { alleRijen } from './alle-rijen'
import { DIENST_KOLOMMEN, dienstUit, type UrenDienst } from './rooster-opslag'
import { isBegonnen } from './tijd'
import { inStukken } from './uren'
import type { Vestiging } from './vestigingen'

type Rij = Record<string, unknown>

export interface Ruil {
  id: string
  dienstId: string
  van: string
  naar: string | null
  status: 'open' | 'overgenomen'
  opmerking: string | null
}

export interface RuilMetDienst extends Ruil {
  dienst: UrenDienst
}

export function ruilUit(r: Rij): Ruil | null {
  if (typeof r.id !== 'string' || typeof r.dienst_id !== 'string' || typeof r.van_medewerker !== 'string') return null
  if (r.status !== 'open' && r.status !== 'overgenomen') return null
  return {
    id: r.id, dienstId: r.dienst_id, van: r.van_medewerker, status: r.status,
    naar: typeof r.naar_medewerker === 'string' ? r.naar_medewerker : null,
    opmerking: typeof r.opmerking === 'string' && r.opmerking.trim() !== '' ? r.opmerking : null,
  }
}

/** Kan deze dienst nog geruild worden door deze persoon? Ook als de uren vooraf zijn doorgegeven; die vervallen dan. */
export function ruilbaar(d: Pick<UrenDienst, 'medewerkerId' | 'uursoort' | 'uurStatus' | 'datum' | 'begin'>, van: string, nu: Date): boolean {
  return d.medewerkerId === van && d.uursoort === 'werk' && d.uurStatus !== 'verwerkt' && !isBegonnen(d, nu)
}

/** Lopende ruilverzoeken van deze clubs (null = alle), op datum. Null = lezen mislukt. */
export async function haalRuilen(admin: SupabaseClient, userId: string, clubs: readonly Vestiging[] | null, nu: Date): Promise<RuilMetDienst[] | null> {
  const gelezen = await alleRijen<Rij>((a, b) => admin.from('pa_ruilverzoeken').select('id, dienst_id, van_medewerker, naar_medewerker, status, opmerking')
    .eq('user_id', userId).in('status', ['open', 'overgenomen']).order('aangemaakt_op').order('id').range(a, b))
  if (!gelezen) return null
  const ruilen = gelezen.flatMap((r) => ruilUit(r) ?? [])
  const diensten = new Map<string, UrenDienst>()
  for (const ids of inStukken([...new Set(ruilen.map((r) => r.dienstId))], 100)) {
    const { data, error } = await admin.from('pa_diensten').select(DIENST_KOLOMMEN).eq('user_id', userId).in('id', ids)
    if (error || !data) return null
    for (const d of (data as unknown as Rij[]).flatMap((r) => dienstUit(r) ?? [])) diensten.set(d.id, d)
  }
  return ruilen
    .flatMap((r) => {
      const dienst = diensten.get(r.dienstId)
      return dienst && ruilbaar(dienst, r.van, nu) && (!clubs || clubs.includes(dienst.vestiging)) ? [{ ...r, dienst }] : []
    })
    .sort((x, y) => x.dienst.datum.localeCompare(y.dienst.datum) || x.dienst.begin.localeCompare(y.dienst.begin))
}
