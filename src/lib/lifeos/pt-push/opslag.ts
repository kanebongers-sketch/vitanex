// ─── PT-app, push: abonnementen in de database (SERVER-ONLY) ────────────────
// Elke query filtert op de LifeOS-gebruiker en de PT'er. Per PT'er hooguit
// MAX_PER_PT toestellen; de oudste gaan eruit.

import type { SupabaseClient } from '@supabase/supabase-js'
import type { PushAbonnement } from '@/lib/club/push/abonnement'
import type { OpgeslagenAbonnement } from '@/lib/club/push/opslag'

const TABEL = 'pt_push_abonnementen'
export const MAX_PER_PT = 5

function log(wat: string, fout: { message: string } | null): void {
  if (fout) console.error(`[pt-push] ${wat} mislukt`, fout.message)
}

export async function bewaarAbonnement(
  admin: SupabaseClient,
  wie: { userId: string; persoonId: string },
  ab: PushAbonnement,
  toestel: string | null,
): Promise<boolean> {
  const { error } = await admin.from(TABEL).upsert(
    { user_id: wie.userId, persoon_id: wie.persoonId, endpoint: ab.endpoint, p256dh: ab.p256dh, auth: ab.auth, toestel, aangemaakt_op: new Date().toISOString() },
    { onConflict: 'endpoint' },
  )
  log('opslaan', error)
  if (error) return false
  const { data } = await admin.from(TABEL).select('id').eq('user_id', wie.userId).eq('persoon_id', wie.persoonId).order('aangemaakt_op', { ascending: false })
  const teVeel = ((data ?? []) as Array<{ id: string }>).slice(MAX_PER_PT).map((r) => r.id)
  if (teVeel.length > 0) log('oude toestellen wissen', (await admin.from(TABEL).delete().in('id', teVeel)).error)
  return true
}

export async function verwijderAbonnement(admin: SupabaseClient, wie: { userId: string; persoonId: string }, endpoint: string | null): Promise<boolean> {
  let q = admin.from(TABEL).delete().eq('user_id', wie.userId).eq('persoon_id', wie.persoonId)
  if (endpoint) q = q.eq('endpoint', endpoint)
  const { error } = await q
  log('verwijderen', error)
  return !error
}

/** Alle toestellen, per PT'er, in de vorm die de verzender van Club verwacht. */
export async function abonnementenPerPt(admin: SupabaseClient, userId: string): Promise<Map<string, OpgeslagenAbonnement[]> | null> {
  const { data, error } = await admin.from(TABEL).select('id, persoon_id, endpoint, p256dh, auth').eq('user_id', userId)
  log('lezen', error)
  if (error) return null
  const uit = new Map<string, OpgeslagenAbonnement[]>()
  for (const r of (data ?? []) as Array<{ id: string; persoon_id: string; endpoint: string; p256dh: string; auth: string }>) {
    const ab: OpgeslagenAbonnement = { id: r.id, userId, lidId: r.persoon_id, endpoint: r.endpoint, p256dh: r.p256dh, auth: r.auth }
    uit.set(r.persoon_id, [...(uit.get(r.persoon_id) ?? []), ab])
  }
  return uit
}

export async function wisAbonnementen(admin: SupabaseClient, ids: readonly string[]): Promise<void> {
  if (ids.length > 0) log('vervallen toestellen wissen', (await admin.from(TABEL).delete().in('id', [...ids])).error)
}

export async function markeerGebruikt(admin: SupabaseClient, ids: readonly string[], nu: Date): Promise<void> {
  if (ids.length > 0) log('markeren', (await admin.from(TABEL).update({ laatst_gebruikt_op: nu.toISOString() }).in('id', [...ids])).error)
}
