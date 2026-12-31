// ─── Personeelsapp: informatie van fitfactory.nl bewaren (SERVER-ONLY) ──────
// Zelfde werking als het groepslesrooster: wie een pagina opent zet het
// verversen in gang zodra de versie ouder is dan een uur; lukt het niet, dan
// blijft de laatste goede versie staan en krijgt Kane na een dag een mail.

import { after } from 'next/server'
import type { SupabaseClient } from '@supabase/supabase-js'
import { haalPagina } from './website'
import { hoeVerversen } from './lessen'
import { meldWebinfo } from './lessen-melding'
import { isWebsleutel, type Clubpagina, type Uitleg, type Websleutel } from './webinfo'
import type { Vestiging } from './vestigingen'

type Inhoud<S extends Websleutel> = S extends Vestiging ? Clubpagina : Uitleg[]
export interface Webinfo<S extends Websleutel = Websleutel> { inhoud: Inhoud<S> | null; opgehaaldOp: string | null }

async function ververs(admin: SupabaseClient, userId: string, s: Websleutel, misluktSinds: string | null): Promise<Webinfo | null> {
  const nu = new Date().toISOString()
  const rij = { user_id: userId, sleutel: s, geprobeerd_op: nu }
  const conflict = { onConflict: 'user_id,sleutel' }
  // Eerst de poging vastleggen, zodat andere schermen niet tegelijk ook gaan halen.
  await admin.from('pa_webinfo').upsert(rij, conflict)
  const inhoud = await haalPagina(s)
  if (!inhoud) {
    await admin.from('pa_webinfo').upsert({ ...rij, mislukt_sinds: misluktSinds ?? nu }, conflict)
    await meldWebinfo(admin, userId)
    return null
  }
  const { error } = await admin.from('pa_webinfo').upsert({ ...rij, inhoud, opgehaald_op: nu, mislukt_sinds: null, gemeld_op: null }, conflict)
  if (error) console.error('[personeel] webinfo bewaren mislukt:', error.message)
  return { inhoud, opgehaaldOp: nu }
}

/** Een pagina van de website; null als de database niet te lezen is. */
export async function haalWebinfo<S extends Websleutel>(admin: SupabaseClient, userId: string, s: S, nu = new Date()): Promise<Webinfo<S> | null> {
  const { data, error } = await admin.from('pa_webinfo').select('sleutel, inhoud, opgehaald_op, geprobeerd_op, mislukt_sinds').eq('user_id', userId).eq('sleutel', s).limit(1)
  if (error || !data) return null
  const r = data.find((x) => isWebsleutel(x.sleutel))
  // Alleen `leesWebpagina` schrijft deze kolom, dus de vorm staat vast.
  const bewaard: Webinfo<S> = { inhoud: (r?.inhoud ?? null) as Inhoud<S> | null, opgehaaldOp: r?.opgehaald_op ?? null }
  const hoe = hoeVerversen(r?.opgehaald_op ?? null, r?.geprobeerd_op ?? null, nu)
  if (hoe === 'eerst') return ((await ververs(admin, userId, s, r?.mislukt_sinds ?? null)) as Webinfo<S> | null) ?? bewaard
  if (hoe === 'achtergrond') after(() => ververs(admin, userId, s, r?.mislukt_sinds ?? null))
  return bewaard
}
