// ─── Personeelsapp: taken lezen (SERVER-ONLY) ───────────────────────────────
// pa_taken, pa_taak_afvink, pa_taak_notities en pa_afsluitrondes (migraties
// 518, 520 en 521). Elke query filtert op de eigenaar (user_id).

import type { SupabaseClient } from '@supabase/supabase-js'
import { alleRijen } from './alle-rijen'
import { afvinkingUitRij, taakUitRij, type Afvinking, type Taak } from './taken'
import type { Vestiging } from './vestigingen'

export interface DagNotitie {
  id: string
  datum: string
  tekst: string
  door: string | null
  op: string
}

export interface Afsluitronde {
  datum: string
  door: string
  openTaken: number
  op: string
}

type Rij = Record<string, unknown>
const rijen = (x: unknown): Rij[] => (Array.isArray(x) ? (x as Rij[]) : [])
const tekst = (v: unknown): string | null => (typeof v === 'string' && v.trim() !== '' ? v : null)

/** Actieve taken, van een vestiging of van alle. Null = lezen mislukt. */
export async function haalTaken(admin: SupabaseClient, userId: string, vestiging: Vestiging | null): Promise<Taak[] | null> {
  const data = await alleRijen<Rij>((begin, eind) => {
    let q = admin.from('pa_taken').select('id, vestiging, titel, uitleg, soort, dagen, min_per_week, indien_nodig, moment, volgorde, teller, aangemaakt_op')
      .eq('user_id', userId).eq('actief', true)
    if (vestiging) q = q.eq('vestiging', vestiging)
    return q.order('volgorde').order('titel').order('id').range(begin, eind)
  })
  return data?.flatMap((r) => taakUitRij(r) ?? []) ?? null
}

/** Vinkjes van deze taken van `van` tot en met `tot`. Null = lezen mislukt. */
export async function haalAfvinkingen(admin: SupabaseClient, userId: string, taken: readonly Taak[], van: string, tot: string): Promise<Afvinking[] | null> {
  if (taken.length === 0) return []
  const ids = taken.map((t) => t.id)
  const uit: Afvinking[] = []
  // In stukken, zodat de adresregel niet te lang wordt bij veel taken.
  for (let i = 0; i < ids.length; i += 150) {
    const data = await alleRijen<Rij>((begin, eind) => admin.from('pa_taak_afvink').select('taak_id, datum, door, medewerker_id, gedaan_op')
      .eq('user_id', userId).in('taak_id', ids.slice(i, i + 150)).gte('datum', van).lte('datum', tot)
      .order('datum').order('taak_id').range(begin, eind))
    if (!data) return null
    uit.push(...data.flatMap((r) => afvinkingUitRij(r) ?? []))
  }
  return uit
}

export async function haalNotities(admin: SupabaseClient, userId: string, vestiging: Vestiging, van: string, tot: string): Promise<DagNotitie[] | null> {
  const data = await alleRijen<Rij>((begin, eind) => admin.from('pa_taak_notities').select('id, datum, tekst, door, aangemaakt_op')
    .eq('user_id', userId).eq('vestiging', vestiging).gte('datum', van).lte('datum', tot)
    .order('aangemaakt_op').order('id').range(begin, eind))
  return data?.flatMap((r) => {
    const id = tekst(r.id)
    const t = tekst(r.tekst)
    const datum = tekst(r.datum)
    const op = tekst(r.aangemaakt_op)
    return id && t && datum && op ? [{ id, tekst: t, datum: datum.slice(0, 10), door: tekst(r.door), op }] : []
  }) ?? null
}

export async function haalAfsluitrondes(admin: SupabaseClient, userId: string, vestiging: Vestiging, van: string, tot: string): Promise<Afsluitronde[] | null> {
  const { data, error } = await admin.from('pa_afsluitrondes').select('datum, door, open_taken, op')
    .eq('user_id', userId).eq('vestiging', vestiging).gte('datum', van).lte('datum', tot).limit(100)
  if (error) return null
  return rijen(data).flatMap((r) => {
    const datum = tekst(r.datum)
    const door = tekst(r.door)
    const op = tekst(r.op)
    return datum && door && op ? [{ datum: datum.slice(0, 10), door, op, openTaken: typeof r.open_taken === 'number' ? r.open_taken : 0 }] : []
  })
}
