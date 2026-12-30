// ─── Personeelsapp: Smartcom lezen (SERVER-ONLY) ────────────────────────────
// Protocollen (pa_protocollen) en wie welke versie gelezen heeft.

import type { SupabaseClient } from '@supabase/supabase-js'
import { alleRijen } from './alle-rijen'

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

/** Wie welke versie gelezen heeft, op "protocol:versie". Null = lezen mislukt. */
async function haalGelezen(admin: SupabaseClient, ids: readonly string[]): Promise<Map<string, Set<string>> | null> {
  const uit = new Map<string, Set<string>>()
  // In stukken, zodat de adresregel niet te lang wordt.
  for (let i = 0; i < ids.length; i += 100) {
    const rijen = await alleRijen<Rij>((van, tot) => admin.from('pa_protocol_gelezen').select('protocol_id, medewerker_id, versie')
      .in('protocol_id', ids.slice(i, i + 100)).order('protocol_id').order('medewerker_id').order('versie').range(van, tot))
    if (!rijen) return null
    for (const r of rijen) {
      const sleutel = `${r.protocol_id}:${r.versie}`
      uit.set(sleutel, (uit.get(sleutel) ?? new Set<string>()).add(String(r.medewerker_id)))
    }
  }
  return uit
}

/** Alle protocollen (concepten alleen als `ookConcept`). Null = lezen mislukt. */
export async function haalProtocollen(admin: SupabaseClient, userId: string, ookConcept: boolean): Promise<Protocol[] | null> {
  const lijst = await alleRijen<Rij>((van, tot) => {
    let q = admin.from('pa_protocollen').select('id, hoofdstuk, titel, inhoud, versie, belangrijk, gepubliceerd, bijgewerkt_op').eq('user_id', userId)
    if (!ookConcept) q = q.eq('gepubliceerd', true)
    return q.order('volgorde').order('id').range(van, tot)
  })
  const gelezen = lijst ? await haalGelezen(admin, lijst.map((r) => String(r.id))) : null
  if (!lijst || !gelezen) return null
  return lijst.map((r) => ({
    id: String(r.id), hoofdstuk: String(r.hoofdstuk), titel: String(r.titel), inhoud: String(r.inhoud ?? ''),
    versie: Number(r.versie), belangrijk: r.belangrijk === true, gepubliceerd: r.gepubliceerd === true,
    bijgewerktOp: String(r.bijgewerkt_op), gelezenDoor: [...(gelezen.get(`${r.id}:${r.versie}`) ?? [])],
  }))
}
