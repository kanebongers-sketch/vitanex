// ─── Personeelsapp: groepslesrooster ophalen en bewaren (SERVER-ONLY) ───────
// Vanzelf actueel: wie de pagina opent zet het verversen in gang zodra de
// versie ouder is dan een uur, en de clubcomputer laadt elke 5 minuten opnieuw.
// Lukt ophalen niet, dan blijft de laatste goede versie staan, met de datum.

import { after } from 'next/server'
import type { SupabaseClient } from '@supabase/supabase-js'
import { meldVastgelopen } from './lessen-melding'
import { hoeVerversen, leesLesrooster, lesroosterUrl, lessenUitRij, type Les } from './lessen'
import { haalEnLees } from './website'
import { isVestiging, type Vestiging } from './vestigingen'

export interface Lesrooster {
  vestiging: Vestiging
  lessen: Les[]
  opgehaaldOp: string | null
}

async function ververs(admin: SupabaseClient, userId: string, v: Vestiging, url: string, misluktSinds: string | null): Promise<Lesrooster | null> {
  const nu = new Date().toISOString()
  const sleutel = { user_id: userId, vestiging: v, geprobeerd_op: nu }
  // Eerst de poging vastleggen, zodat andere schermen niet tegelijk ook gaan halen.
  await admin.from('pa_lesroosters').upsert(sleutel, { onConflict: 'user_id,vestiging' })
  const lessen = await haalEnLees(url, `groepslesrooster ${v}`, leesLesrooster)
  if (!lessen) {
    await admin.from('pa_lesroosters').upsert({ ...sleutel, mislukt_sinds: misluktSinds ?? nu }, { onConflict: 'user_id,vestiging' })
    await meldVastgelopen(admin, userId)
    return null
  }
  const { error } = await admin.from('pa_lesroosters').upsert({ ...sleutel, lessen, opgehaald_op: nu, mislukt_sinds: null, gemeld_op: null }, { onConflict: 'user_id,vestiging' })
  if (error) console.error('[personeel] groepslesrooster bewaren mislukt:', error.message)
  return { vestiging: v, lessen, opgehaaldOp: nu }
}

/** Het rooster van deze clubs; null als de database niet te lezen is. */
export async function haalLesroosters(admin: SupabaseClient, userId: string, clubs: readonly Vestiging[], nu = new Date()): Promise<Lesrooster[] | null> {
  const { data, error } = await admin.from('pa_lesroosters').select('vestiging, lessen, opgehaald_op, geprobeerd_op, mislukt_sinds').eq('user_id', userId).in('vestiging', [...clubs])
  if (error || !data) return null
  const rijen = new Map(data.filter((r) => isVestiging(r.vestiging)).map((r) => [r.vestiging as Vestiging, r]))
  return Promise.all(clubs.map(async (v) => {
    const url = lesroosterUrl(v)
    if (!url) return { vestiging: v, lessen: [], opgehaaldOp: null }
    const r = rijen.get(v)
    const nuBewaard: Lesrooster = { vestiging: v, lessen: lessenUitRij(r?.lessen), opgehaaldOp: r?.opgehaald_op ?? null }
    const hoe = hoeVerversen(r?.opgehaald_op ?? null, r?.geprobeerd_op ?? null, nu)
    if (hoe === 'eerst') return (await ververs(admin, userId, v, url, r?.mislukt_sinds ?? null)) ?? nuBewaard
    if (hoe === 'achtergrond') after(() => ververs(admin, userId, v, url, r?.mislukt_sinds ?? null))
    return nuBewaard
  }))
}
