// ─── Personeelsapp, wijzigen: notitieboeken (SERVER-ONLY) ───
// Alleen aanroepen via `voerUit` (../acties.ts): die controleert eerst de rechten.

import { isId } from '../invoer'
import { leesNotitieInvoer } from '../notities'
import { MISLUKT, nee, nu, ok, type Handler } from './kern'

const WEG = 'Deze notitie bestaat niet meer.'
const NET_GEWIJZIGD = 'Iemand anders heeft deze notitie net gewijzigd. Kopieer je tekst, vernieuw de pagina en voeg hem samen.'

export const notities: Record<string, Handler> = {
  async nieuw(c, b) {
    const n = leesNotitieInvoer(b)
    if (!n.ok) return n
    const { data, error } = await c.admin.from('pa_notities').insert({ user_id: c.userId, ...n.waarde, aangemaakt_door: c.door, bijgewerkt_door: c.door }).select('id').single()
    return error ? nee(MISLUKT) : ok({ id: (data as { id: string }).id })
  },
  /** Met `bijgewerktOp` (de stand die iemand op het scherm had) wordt de tekst van een ander nooit overschreven. */
  async wijzig(c, b) {
    if (!isId(b.id)) return nee('Onbekende notitie.')
    const n = leesNotitieInvoer(b)
    if (!n.ok) return n
    // De club ligt vast: een notitie verhuist nooit naar een andere club.
    let q = c.admin.from('pa_notities').update({ titel: n.waarde.titel, inhoud: n.waarde.inhoud, vastgezet: n.waarde.vastgezet, bijgewerkt_door: c.door, bijgewerkt_op: nu() })
      .eq('user_id', c.userId).eq('id', b.id)
    if (typeof b.bijgewerktOp === 'string') q = q.eq('bijgewerkt_op', b.bijgewerktOp)
    const { data, error } = await q.select('id')
    if (error) return nee(MISLUKT)
    if (data?.length === 1) return ok()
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
