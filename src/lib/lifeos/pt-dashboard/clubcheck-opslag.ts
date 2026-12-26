// ─── PT-app — club check: lezen en schrijven (SERVER-ONLY) ──────────────────
// Tabel pt_clubchecks (migratie 511). Lezen doen Kane en de eigenaren (via de
// pagina's); schrijven alleen Kane, via de founder-API /api/lifeos/pt-clubcheck.

import type { SupabaseClient } from '@supabase/supabase-js'
import { isClub } from './clubs'
import { leesOpmerkingen, leesScores, type CheckInvoer, type ClubCheck } from './clubcheck'

const KOLOMMEN = 'id, club, datum, scores, opmerkingen, notitie'
/** Ruim genoeg voor twee jaar wekelijkse bezoeken aan alle clubs. */
const MAX_RIJEN = 2000

function naarCheck(r: Record<string, unknown>): ClubCheck | null {
  if (typeof r.id !== 'string' || !isClub(r.club) || typeof r.datum !== 'string') return null
  return {
    id: r.id,
    club: r.club,
    datum: r.datum,
    scores: leesScores(r.scores),
    opmerkingen: leesOpmerkingen(r.opmerkingen),
    notitie: typeof r.notitie === 'string' && r.notitie ? r.notitie : null,
  }
}

/** Alle checks, nieuwste eerst. Null = lezen mislukt. */
export async function haalClubchecks(admin: SupabaseClient, userId: string): Promise<ClubCheck[] | null> {
  const { data, error } = await admin
    .from('pt_clubchecks')
    .select(KOLOMMEN)
    .eq('user_id', userId)
    .order('datum', { ascending: false })
    .order('aangemaakt_op', { ascending: false })
    .limit(MAX_RIJEN)
  if (error || !Array.isArray(data)) return null
  return (data as Record<string, unknown>[]).flatMap((r) => naarCheck(r) ?? [])
}

/** Een check. Null = bestaat niet (of lezen mislukt). */
export async function haalClubcheck(admin: SupabaseClient, userId: string, id: string): Promise<ClubCheck | null> {
  const { data } = await admin.from('pt_clubchecks').select(KOLOMMEN).eq('user_id', userId).eq('id', id).maybeSingle()
  return data ? naarCheck(data as Record<string, unknown>) : null
}

const rij = (c: CheckInvoer) => ({ club: c.club, datum: c.datum, scores: c.scores, opmerkingen: c.opmerkingen, notitie: c.notitie })

export async function voegClubcheckToe(admin: SupabaseClient, userId: string, c: CheckInvoer): Promise<string | null> {
  const { data, error } = await admin.from('pt_clubchecks').insert({ user_id: userId, ...rij(c) }).select('id').single()
  return error || !data ? null : (data.id as string)
}

export async function wijzigClubcheck(admin: SupabaseClient, userId: string, id: string, c: CheckInvoer): Promise<'ok' | 'niet_gevonden' | 'db'> {
  const { data, error } = await admin
    .from('pt_clubchecks')
    .update({ ...rij(c), bijgewerkt_op: new Date().toISOString() })
    .eq('user_id', userId)
    .eq('id', id)
    .select('id')
  if (error) return 'db'
  return Array.isArray(data) && data.length === 1 ? 'ok' : 'niet_gevonden'
}

export async function verwijderClubcheck(admin: SupabaseClient, userId: string, id: string): Promise<'ok' | 'niet_gevonden' | 'db'> {
  const { data, error } = await admin.from('pt_clubchecks').delete().eq('user_id', userId).eq('id', id).select('id')
  if (error) return 'db'
  return Array.isArray(data) && data.length === 1 ? 'ok' : 'niet_gevonden'
}
