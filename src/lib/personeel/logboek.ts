// ─── Personeelsapp: logboek van wijzigingen (SERVER-ONLY) ───────────────────
// Wie deed wat, wanneer en bij welk record. Nooit de inhoud (geen namen van
// zieken, geen teksten). Mislukt het loggen, dan blijft de wijziging gewoon staan.

import type { Context } from './acties/kern'
import { zichtbarePlekken, zichtbareVestigingen } from './afscherming'
import { isId } from './invoer'
import { isPlek, type Plek } from './notities'

/** Een notitie slaat zichzelf op tijdens het typen: een regel per persoon per notitie per 10 minuten is genoeg. */
const VEL_RUST_MS = 10 * 60_000

async function alGelogd(c: Context, record: string): Promise<boolean> {
  const { data } = await c.admin.from('pa_logboek').select('id').eq('user_id', c.userId).eq('door', c.door)
    .eq('onderdeel', 'notities').eq('actie', 'wijzig').eq('record_id', record).gte('op', new Date(Date.now() - VEL_RUST_MS).toISOString()).limit(1)
  return (data?.length ?? 0) > 0
}

export async function schrijfLogboek(c: Context, onderdeel: string, actie: string, b: Record<string, unknown>): Promise<void> {
  // Alleen een plek van deze persoon: invoer die de actie niet gebruikt mag niets verzinnen.
  const eigen: readonly Plek[] = [...zichtbareVestigingen(c.sessie), ...zichtbarePlekken(c.sessie)]
  const plek = [b.vestiging, b.plek].find((p) => isPlek(p) && eigen.includes(p)) ?? null
  const record = [b.id, b.dienstId, b.taakId].find(isId) ?? null
  if (onderdeel === 'notities' && actie === 'wijzig' && record && (await alGelogd(c, record))) return
  const { error } = await c.admin.from('pa_logboek').insert({
    user_id: c.userId, door: c.door, medewerker_id: c.sessie.id ?? null, laag: c.sessie.laag, onderdeel, actie, vestiging: plek, record_id: record,
  })
  if (error) console.error('[personeel-logboek] schrijven mislukt', onderdeel, actie)
}
