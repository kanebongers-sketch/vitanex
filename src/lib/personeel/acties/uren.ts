// ─── Personeelsapp, wijzigen: gewerkte uren (SERVER-ONLY) ───
// Alleen aanroepen via `voerUit` (../acties.ts): die controleert eerst de rechten.

import { isId, leesUren } from '../invoer'
import { MISLUKT, nee, nu, ok, type Handler } from './kern'

export const uren: Record<string, Handler> = {
  /** Gewerkte tijd doorgeven voor een dienst (trainer, of de leiding namens hem). */
  async doorgeven(c, b) {
    if (!isId(b.id)) return nee('Onbekende dienst.')
    const u = leesUren(b)
    if (!u.ok) return u
    const { data, error } = await c.admin.from('pa_diensten').update({
      gewerkt_begin: u.waarde.begin, gewerkt_eind: u.waarde.eind, pauze_min: u.waarde.pauzeMin, uren_opmerking: u.waarde.opmerking,
      uur_status: 'doorgegeven', bijgewerkt_op: nu(),
    }).eq('user_id', c.userId).eq('id', b.id).not('medewerker_id', 'is', null).in('uur_status', ['gepland', 'doorgegeven']).select('id')
    if (error) return nee(MISLUKT)
    return data && data.length > 0 ? ok() : nee('Deze uren zijn al goedgekeurd.')
  },
  async goedkeuren(c, b) {
    const ids = Array.isArray(b.ids) ? b.ids.filter(isId).slice(0, 500) : []
    if (ids.length === 0) return nee('Kies de uren die je goedkeurt.')
    const { data, error } = await c.admin.from('pa_diensten').update({ uur_status: 'goedgekeurd', goedgekeurd_door: c.door, goedgekeurd_op: nu(), bijgewerkt_op: nu() })
      .eq('user_id', c.userId).in('id', ids).eq('uur_status', 'doorgegeven').select('id')
    return error ? nee(MISLUKT) : ok({ aantal: data?.length ?? 0 })
  },
  async terug(c, b) {
    if (!isId(b.id)) return nee('Onbekende dienst.')
    const { error } = await c.admin.from('pa_diensten').update({ uur_status: 'doorgegeven', goedgekeurd_door: null, goedgekeurd_op: null, bijgewerkt_op: nu() })
      .eq('user_id', c.userId).eq('id', b.id).eq('uur_status', 'goedgekeurd')
    return error ? nee(MISLUKT) : ok()
  },
  async verwerkt(c, b) {
    const ids = Array.isArray(b.ids) ? b.ids.filter(isId).slice(0, 2000) : []
    if (ids.length === 0) return nee('Geen goedgekeurde uren gekozen.')
    const { data, error } = await c.admin.from('pa_diensten').update({ uur_status: 'verwerkt', bijgewerkt_op: nu() })
      .eq('user_id', c.userId).in('id', ids).eq('uur_status', 'goedgekeurd').select('id')
    return error ? nee(MISLUKT) : ok({ aantal: data?.length ?? 0 })
  },
}
