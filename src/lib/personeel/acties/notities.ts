// ─── Personeelsapp, wijzigen: notitieboeken (SERVER-ONLY) ───
// Alleen aanroepen via `voerUit` (../acties.ts): die controleert eerst de rechten.

import { isId } from '../invoer'
import { NET_GEWIJZIGD, NOTITIE_WEG as WEG, leesNotitieInvoer } from '../notities'
import { MISLUKT, nee, nu, ok, type Handler } from './kern'

export const notities: Record<string, Handler> = {
  async nieuw(c, b) {
    const n = leesNotitieInvoer(b)
    if (!n.ok) return n
    const { data, error } = await c.admin.from('pa_notities').insert({ user_id: c.userId, ...n.waarde, aangemaakt_door: c.door, bijgewerkt_door: c.door }).select('id, bijgewerkt_op').single()
    const rij = data as { id: string; bijgewerkt_op: string } | null
    return error || !rij ? nee(MISLUKT) : ok({ id: rij.id, bijgewerktOp: rij.bijgewerkt_op })
  },
  /** Het vel slaat zichzelf op; het antwoord is de nieuwe stand voor de volgende keer.
   *  Met `bijgewerktOp` (de stand die iemand op het scherm had) wordt de tekst van een ander nooit overschreven. */
  async wijzig(c, b) {
    if (!isId(b.id)) return nee('Onbekende notitie.')
    const n = leesNotitieInvoer(b)
    if (!n.ok) return n
    // De club ligt vast: een notitie verhuist nooit naar een andere club.
    let q = c.admin.from('pa_notities').update({ titel: n.waarde.titel, inhoud: n.waarde.inhoud, bijgewerkt_door: c.door, bijgewerkt_op: nu() })
      .eq('user_id', c.userId).eq('id', b.id)
    if (typeof b.bijgewerktOp === 'string') q = q.eq('bijgewerkt_op', b.bijgewerktOp)
    const { data, error } = await q.select('id, bijgewerkt_op')
    if (error) return nee(MISLUKT)
    if (data?.length === 1) return ok({ id: b.id, bijgewerktOp: (data[0] as { bijgewerkt_op: string }).bijgewerkt_op })
    const { data: er, error: f } = await c.admin.from('pa_notities').select('id').eq('user_id', c.userId).eq('id', b.id).maybeSingle()
    return nee(f ? MISLUKT : er ? NET_GEWIJZIGD : WEG)
  },
  async vastzetten(c, b) {
    if (!isId(b.id)) return nee('Onbekende notitie.')
    const { data, error } = await c.admin.from('pa_notities').update({ vastgezet: b.vastgezet === true }).eq('user_id', c.userId).eq('id', b.id).select('id')
    if (error) return nee(MISLUKT)
    return data?.length === 1 ? ok() : nee(WEG)
  },
  async weg(c, b) {
    if (!isId(b.id)) return nee('Onbekende notitie.')
    const { data, error } = await c.admin.from('pa_notities').delete().eq('user_id', c.userId).eq('id', b.id).select('id')
    if (error) return nee(MISLUKT)
    return data?.length === 1 ? ok() : nee(WEG)
  },
}
