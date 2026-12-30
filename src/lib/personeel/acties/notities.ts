// ─── Personeelsapp, wijzigen: notitieboeken (SERVER-ONLY) ───
// Alleen aanroepen via `voerUit` (../acties.ts): die controleert eerst de rechten.

import { isId } from '../invoer'
import { leesNotitieInvoer } from '../notities'
import { MISLUKT, nee, nu, ok, type Handler } from './kern'

export const notities: Record<string, Handler> = {
  async nieuw(c, b) {
    const n = leesNotitieInvoer(b)
    if (!n.ok) return n
    const { data, error } = await c.admin.from('pa_notities').insert({ user_id: c.userId, ...n.waarde, aangemaakt_door: c.door, bijgewerkt_door: c.door }).select('id').single()
    return error ? nee(MISLUKT) : ok({ id: (data as { id: string }).id })
  },
  async wijzig(c, b) {
    if (!isId(b.id)) return nee('Onbekende notitie.')
    const n = leesNotitieInvoer(b)
    if (!n.ok) return n
    // De club ligt vast: een notitie verhuist nooit naar een andere club.
    const { data, error } = await c.admin.from('pa_notities').update({ titel: n.waarde.titel, inhoud: n.waarde.inhoud, vastgezet: n.waarde.vastgezet, bijgewerkt_door: c.door, bijgewerkt_op: nu() }).eq('user_id', c.userId).eq('id', b.id).select('id')
    return error || !data || data.length === 0 ? nee(MISLUKT) : ok()
  },
  async vastzetten(c, b) {
    if (!isId(b.id)) return nee('Onbekende notitie.')
    const { error } = await c.admin.from('pa_notities').update({ vastgezet: b.vastgezet === true }).eq('user_id', c.userId).eq('id', b.id)
    return error ? nee(MISLUKT) : ok()
  },
  async weg(c, b) {
    if (!isId(b.id)) return nee('Onbekende notitie.')
    const { error } = await c.admin.from('pa_notities').delete().eq('user_id', c.userId).eq('id', b.id)
    return error ? nee(MISLUKT) : ok()
  },
}
