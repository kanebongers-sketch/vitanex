// ─── Personeelsapp, wijzigen: protocollen (SERVER-ONLY) ───
// Alleen aanroepen via `voerUit` (../acties.ts): die controleert eerst de rechten.

import { isId, leesProtocol } from '../invoer'
import { SMARTCOM_HOOFDSTUKKEN } from '../lagen'
import { eigenMedewerker } from './eigen'
import { MISLUKT, medewerkerBestaat, nee, nu, ok, type Handler } from './kern'

const WEG = 'Dit protocol bestaat niet meer.'
const NET_GEWIJZIGD = 'Iemand anders heeft dit protocol net gewijzigd. Kopieer je tekst, vernieuw de pagina en voeg hem samen.'

export const smartcom: Record<string, Handler> = {
  async nieuw(c, b) {
    const p = leesProtocol(b, SMARTCOM_HOOFDSTUKKEN)
    if (!p.ok) return p
    const { data: laatste, error: f } = await c.admin.from('pa_protocollen').select('volgorde').eq('user_id', c.userId).order('volgorde', { ascending: false }).limit(1)
    if (f) return nee(MISLUKT)
    const hoogste = Number((laatste?.[0] as { volgorde?: unknown } | undefined)?.volgorde) || 0
    const { data, error } = await c.admin.from('pa_protocollen')
      .insert({ user_id: c.userId, ...p.waarde, volgorde: Math.min(2_147_483_647, hoogste + 1) }).select('id').single()
    return error ? nee(MISLUKT) : ok({ id: (data as { id: string }).id })
  },
  /**
   * Opslaan; met `nieuweVersie` telt het als wijziging die iedereen opnieuw
   * moet lezen. Een gepubliceerd protocol verdwijnt alleen uit Smartcom met
   * `depubliceren`, en een versie van een ander wordt nooit overschreven.
   */
  async wijzig(c, b) {
    if (!isId(b.id)) return nee('Onbekend protocol.')
    const p = leesProtocol(b, SMARTCOM_HOOFDSTUKKEN)
    if (!p.ok) return p
    const { data, error: f } = await c.admin.from('pa_protocollen').select('versie, gepubliceerd, bijgewerkt_op').eq('user_id', c.userId).eq('id', b.id).maybeSingle()
    if (f) return nee(MISLUKT)
    if (!data) return nee(WEG)
    const oud = data as { versie: number; gepubliceerd: boolean; bijgewerkt_op: string }
    if (typeof b.bijgewerktOp === 'string' && b.bijgewerktOp !== oud.bijgewerkt_op) return nee(NET_GEWIJZIGD)
    if (oud.gepubliceerd && !p.waarde.gepubliceerd && b.depubliceren !== true) return nee('Dit protocol staat al in Smartcom. Kies Van Smartcom halen als het team het niet meer mag zien.')
    const { data: rijen, error } = await c.admin.from('pa_protocollen')
      .update({ ...p.waarde, versie: oud.versie + (b.nieuweVersie === true ? 1 : 0), bijgewerkt_op: nu() })
      .eq('user_id', c.userId).eq('id', b.id).eq('bijgewerkt_op', oud.bijgewerkt_op).select('id')
    if (error) return nee(MISLUKT)
    return rijen?.length === 1 ? ok() : nee(NET_GEWIJZIGD)
  },
  async weg(c, b) {
    if (!isId(b.id)) return nee('Onbekend protocol.')
    const { data, error } = await c.admin.from('pa_protocollen').delete().eq('user_id', c.userId).eq('id', b.id).select('id')
    if (error) return nee(MISLUKT)
    return data?.length === 1 ? ok() : nee(WEG)
  },
  /** Gelezen telt voor de versie die iemand echt op het scherm had. */
  async gelezen(c, b) {
    const medewerkerId = eigenMedewerker(c.sessie) ?? b.medewerkerId
    if (!isId(b.id) || !isId(medewerkerId)) return nee('Onbekend protocol.')
    const { data, error: f } = await c.admin.from('pa_protocollen').select('versie').eq('user_id', c.userId).eq('id', b.id).eq('gepubliceerd', true).maybeSingle()
    if (f) return nee(MISLUKT)
    if (!data || !(await medewerkerBestaat(c, medewerkerId))) return nee(WEG)
    const { versie } = data as { versie: number }
    if (b.versie !== versie) return nee('Dit protocol is net gewijzigd. Vernieuw de pagina en lees de nieuwe versie.')
    const { error } = await c.admin.from('pa_protocol_gelezen').upsert({ protocol_id: b.id, medewerker_id: medewerkerId, versie })
    return error ? nee(MISLUKT) : ok()
  },
}
