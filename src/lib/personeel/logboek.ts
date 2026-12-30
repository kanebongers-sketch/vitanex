// ─── Personeelsapp: logboek van wijzigingen (SERVER-ONLY) ───────────────────
// Wie deed wat, wanneer en bij welk record. Nooit de inhoud (geen namen van
// zieken, geen teksten). Mislukt het loggen, dan blijft de wijziging gewoon staan.

import type { Context } from './acties/kern'
import { zichtbarePlekken } from './afscherming'
import { isId } from './invoer'
import { isPlek } from './notities'

export async function schrijfLogboek(c: Context, onderdeel: string, actie: string, b: Record<string, unknown>): Promise<void> {
  // Alleen een plek van deze persoon: invoer die de actie niet gebruikt mag niets verzinnen.
  const eigen = zichtbarePlekken(c.sessie)
  const plek = [b.vestiging, b.plek].find((p) => isPlek(p) && eigen.includes(p)) ?? null
  const record = [b.id, b.dienstId, b.taakId].find(isId) ?? null
  const { error } = await c.admin.from('pa_logboek').insert({
    user_id: c.userId, door: c.door, medewerker_id: c.sessie.id ?? null, laag: c.sessie.laag, onderdeel, actie, vestiging: plek, record_id: record,
  })
  if (error) console.error('[personeel-logboek] schrijven mislukt', onderdeel, actie)
}
