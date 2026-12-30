// ─── Personeelsapp, wijzigen: protocollen (SERVER-ONLY) ───
// Alleen aanroepen via `voerUit` (../acties.ts): die controleert eerst de rechten.

import { isId, leesProtocol } from '../invoer'
import { SMARTCOM_HOOFDSTUKKEN } from '../lagen'
import { MISLUKT, medewerkerBestaat, nee, nu, ok, type Handler } from './kern'

export const smartcom: Record<string, Handler> = {
  async nieuw(c, b) {
    const p = leesProtocol(b, SMARTCOM_HOOFDSTUKKEN)
    if (!p.ok) return p
    const { data, error } = await c.admin.from('pa_protocollen').insert({ user_id: c.userId, ...p.waarde, volgorde: Date.now() % 1_000_000_000 }).select('id').single()
    return error ? nee(MISLUKT) : ok({ id: (data as { id: string }).id })
  },
  /** Opslaan; met `nieuweVersie` telt het als wijziging die iedereen opnieuw moet lezen. */
  async wijzig(c, b) {
    if (!isId(b.id)) return nee('Onbekend protocol.')
    const p = leesProtocol(b, SMARTCOM_HOOFDSTUKKEN)
    if (!p.ok) return p
    const { data: oud } = await c.admin.from('pa_protocollen').select('versie').eq('user_id', c.userId).eq('id', b.id).maybeSingle()
    if (!oud) return nee('Onbekend protocol.')
    const versie = (oud as { versie: number }).versie + (b.nieuweVersie === true ? 1 : 0)
    const { error } = await c.admin.from('pa_protocollen').update({ ...p.waarde, versie, bijgewerkt_op: nu() }).eq('user_id', c.userId).eq('id', b.id)
    return error ? nee(MISLUKT) : ok()
  },
  async weg(c, b) {
    if (!isId(b.id)) return nee('Onbekend protocol.')
    const { error } = await c.admin.from('pa_protocollen').delete().eq('user_id', c.userId).eq('id', b.id)
    return error ? nee(MISLUKT) : ok()
  },
  async gelezen(c, b) {
    if (!isId(b.id) || !isId(b.medewerkerId)) return nee('Onbekend protocol.')
    const { data } = await c.admin.from('pa_protocollen').select('versie').eq('user_id', c.userId).eq('id', b.id).eq('gepubliceerd', true).maybeSingle()
    if (!data || !(await medewerkerBestaat(c, b.medewerkerId))) return nee('Onbekend protocol.')
    const { error } = await c.admin.from('pa_protocol_gelezen').upsert({ protocol_id: b.id, medewerker_id: b.medewerkerId, versie: (data as { versie: number }).versie })
    return error ? nee(MISLUKT) : ok()
  },
}
