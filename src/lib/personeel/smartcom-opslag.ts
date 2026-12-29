// ─── Personeelsapp: Smartcom lezen (SERVER-ONLY) ────────────────────────────
// Protocollen (pa_protocollen) en wie welke versie gelezen heeft.

import type { SupabaseClient } from '@supabase/supabase-js'

export interface Protocol {
  id: string
  hoofdstuk: string
  titel: string
  inhoud: string
  versie: number
  belangrijk: boolean
  gepubliceerd: boolean
  bijgewerktOp: string
  /** Medewerkers die deze versie gelezen hebben. */
  gelezenDoor: string[]
}

type Rij = Record<string, unknown>

/** Alle protocollen (concepten alleen als `ookConcept`). Null = lezen mislukt. */
export async function haalProtocollen(admin: SupabaseClient, userId: string, ookConcept: boolean): Promise<Protocol[] | null> {
  let q = admin.from('pa_protocollen').select('id, hoofdstuk, titel, inhoud, versie, belangrijk, gepubliceerd, bijgewerkt_op')
    .eq('user_id', userId).order('volgorde').limit(1000)
  if (!ookConcept) q = q.eq('gepubliceerd', true)
  const { data, error } = await q
  if (error) return null
  const lijst = (data ?? []) as Rij[]
  const ids = lijst.map((r) => String(r.id))
  const gelezen = new Map<string, Set<string>>()
  if (ids.length > 0) {
    const { data: g, error: e2 } = await admin.from('pa_protocol_gelezen').select('protocol_id, medewerker_id, versie').in('protocol_id', ids)
    if (e2) return null
    for (const r of (g ?? []) as Rij[]) {
      const sleutel = `${r.protocol_id}:${r.versie}`
      if (!gelezen.has(sleutel)) gelezen.set(sleutel, new Set())
      gelezen.get(sleutel)?.add(String(r.medewerker_id))
    }
  }
  return lijst.map((r) => ({
    id: String(r.id), hoofdstuk: String(r.hoofdstuk), titel: String(r.titel), inhoud: String(r.inhoud ?? ''),
    versie: Number(r.versie), belangrijk: r.belangrijk === true, gepubliceerd: r.gepubliceerd === true,
    bijgewerktOp: String(r.bijgewerkt_op), gelezenDoor: [...(gelezen.get(`${r.id}:${r.versie}`) ?? [])],
  }))
}
