// ─── Personeelsapp, wijzigen: ziek en verlof (SERVER-ONLY) ───
// Alleen aanroepen via `voerUit` (../acties.ts): die controleert eerst de rechten.

import { isId, leesAfwezig } from '../invoer'
import { isDatum } from '../tijd'
import { MISLUKT, medewerkerBestaat, nee, nu, ok, type Context, type Handler } from './kern'

export const afwezig: Record<string, Handler> = {
  async melden(c, b) {
    const a = leesAfwezig(b)
    if (!a.ok) return a
    if (!(await medewerkerBestaat(c, a.waarde.medewerkerId))) return nee('Onbekende medewerker.')
    const status = a.waarde.soort === 'ziek' ? 'gemeld' : 'aangevraagd'
    const { error } = await c.admin.from('pa_afwezigheid').insert({
      user_id: c.userId, medewerker_id: a.waarde.medewerkerId, soort: a.waarde.soort, van: a.waarde.van, tot: a.waarde.tot, status, opmerking: a.waarde.opmerking,
    })
    if (error) return nee(MISLUKT)
    // Ziek: de diensten in die periode worden open, zodat de clubmanager ze kan vullen.
    if (a.waarde.soort === 'ziek') await openDiensten(c, a.waarde.medewerkerId, a.waarde.van, a.waarde.tot ?? a.waarde.van)
    return ok()
  },
  async beter(c, b) {
    if (!isId(b.id) || !isDatum(b.datum)) return nee('Kies de dag dat iemand beter is.')
    const { error } = await c.admin.from('pa_afwezigheid').update({ status: 'beter', tot: b.datum, bijgewerkt_op: nu() })
      .eq('user_id', c.userId).eq('id', b.id).eq('soort', 'ziek').eq('status', 'gemeld').lte('van', b.datum)
    return error ? nee(MISLUKT) : ok()
  },
  async beslis(c, b) {
    if (!isId(b.id)) return nee('Onbekende aanvraag.')
    const { data, error } = await c.admin.from('pa_afwezigheid').update({ status: b.goed === true ? 'goedgekeurd' : 'afgewezen', behandeld_door: c.door, bijgewerkt_op: nu() })
      .eq('user_id', c.userId).eq('id', b.id).eq('soort', 'verlof').eq('status', 'aangevraagd').select('medewerker_id, van, tot')
    if (error) return nee(MISLUKT)
    const r = (data ?? [])[0] as { medewerker_id: string; van: string; tot: string } | undefined
    if (r && b.goed === true) await openDiensten(c, r.medewerker_id, r.van, r.tot)
    return ok()
  },
}

/** Diensten van iemand die ziek is of verlof heeft: open zetten (nog niet doorgegeven). */
async function openDiensten(c: Context, medewerkerId: string, van: string, tot: string): Promise<void> {
  await c.admin.from('pa_diensten').update({ medewerker_id: null, bijgewerkt_op: nu() })
    .eq('user_id', c.userId).eq('medewerker_id', medewerkerId).gte('datum', van).lte('datum', tot).eq('uur_status', 'gepland')
}
