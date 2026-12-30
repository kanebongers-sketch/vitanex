// ─── Personeelsapp, wijzigen: het team (SERVER-ONLY) ───
// Alleen aanroepen via `voerUit` (../acties.ts): die controleert eerst de rechten.

import { isId, leesMedewerker, type Uitkomst } from '../invoer'
import { dagSleutelNl } from '@/lib/lifeos/leads/leads'
import { MISLUKT, nee, nu, ok, type Handler } from './kern'

/** Een dubbel e-mailadres (de inlognaam) krijgt een eigen melding. */
const reden = (e: { code?: string }): string => (e.code === '23505' ? 'Iemand anders heeft dit e-mailadres al.' : MISLUKT)

export const team: Record<string, Handler> = {
  async nieuw(c, b) {
    const m = leesMedewerker(b)
    if (!m.ok) return m
    const { error } = await c.admin.from('pa_medewerkers').insert({ user_id: c.userId, ...medewerkerRij(m.waarde) })
    return error ? nee(reden(error)) : ok()
  },
  async wijzig(c, b) {
    if (!isId(b.id)) return nee('Onbekende medewerker.')
    const m = leesMedewerker(b)
    if (!m.ok) return m
    const { data, error } = await c.admin.from('pa_medewerkers').update({ ...medewerkerRij(m.waarde), bijgewerkt_op: nu() }).eq('user_id', c.userId).eq('id', b.id).select('id')
    if (error) return nee(reden(error))
    return data?.length === 1 ? ok() : nee('Deze medewerker bestaat niet meer.')
  },
  /** Uit dienst: niet meer in te plannen; geplande diensten vanaf vandaag worden open. */
  async uitDienst(c, b) {
    if (!isId(b.id)) return nee('Onbekende medewerker.')
    const { data, error } = await c.admin.from('pa_medewerkers').update({ actief: false, bijgewerkt_op: nu() }).eq('user_id', c.userId).eq('id', b.id).select('id')
    if (error) return nee(MISLUKT)
    if (data?.length !== 1) return nee('Deze medewerker bestaat niet meer.')
    const { error: f } = await c.admin.from('pa_diensten').update({ medewerker_id: null, bijgewerkt_op: nu() })
      .eq('user_id', c.userId).eq('medewerker_id', b.id).gte('datum', dagSleutelNl(new Date())).eq('uur_status', 'gepland')
    return f ? nee('De medewerker is uit dienst, maar de geplande diensten staan nog op naam. Zet ze in het rooster open.') : ok()
  },
}

function medewerkerRij(m: ReturnType<typeof leesMedewerker> extends Uitkomst<infer T> ? T : never) {
  return { naam: m.naam, email: m.email, telefoon: m.telefoon, laag: m.laag, vestigingen: m.vestigingen, kleur: m.kleur, contracturen: m.contracturen }
}
