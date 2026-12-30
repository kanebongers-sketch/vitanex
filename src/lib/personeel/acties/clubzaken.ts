// ─── Personeelsapp, wijzigen: clubzaken (SERVER-ONLY) ───
// Alleen aanroepen via `voerUit` (../acties.ts): die controleert eerst de rechten.

import { isId } from '../invoer'
import { isStatus, leesClubzaak, leesRoute } from '../clubzaken'
import { mailClubzaak } from '../clubzaak-mail'
import { MISLUKT, nee, nu, ok, type Handler } from './kern'

export const clubzaken: Record<string, Handler> = {
  async nieuw(c, b) {
    const z = leesClubzaak(b)
    if (!z.ok) return z
    const v = z.waarde
    const { error } = await c.admin.from('pa_clubzaken').insert({
      user_id: c.userId, vestiging: v.vestiging, soort: v.soort, titel: v.titel, omschrijving: v.omschrijving,
      bedrag_cent: v.bedragCent, datum: v.datum, urgent: v.urgent, door: c.door,
    })
    if (error) return nee(MISLUKT)
    const { data: route } = await c.admin.from('pa_clubzaak_routes').select('emails').eq('user_id', c.userId).eq('soort', v.soort).maybeSingle()
    const emails = Array.isArray((route as { emails?: unknown } | null)?.emails) ? (route as { emails: string[] }).emails : []
    return ok({ mail: await mailClubzaak(v, c.door, emails) })
  },
  /** Regiomanager: wie deze soort afhandelt en welke adressen een mail krijgen. */
  async route(c, b) {
    const r = leesRoute(b)
    if (!r.ok) return r
    const ids = r.waarde.behandelaars
    if (ids.length > 0) {
      const { data } = await c.admin.from('pa_medewerkers').select('id').eq('user_id', c.userId).eq('actief', true).in('id', ids)
      if ((data ?? []).length !== ids.length) return nee('Onbekende medewerker.')
    }
    const { error } = await c.admin.from('pa_clubzaak_routes').upsert({
      user_id: c.userId, soort: r.waarde.soort, behandelaars: ids, emails: r.waarde.emails, bijgewerkt_door: c.door, bijgewerkt_op: nu(),
    })
    return error ? nee(MISLUKT) : ok()
  },
  /** Regiomanager: status zetten, met een korte reactie voor de clubmanager. */
  async status(c, b) {
    if (!isId(b.id) || !isStatus(b.status)) return nee('Onbekende zaak.')
    const reactie = typeof b.reactie === 'string' && b.reactie.trim() ? b.reactie.trim().slice(0, 1000) : null
    const klaar = b.status === 'klaar' || b.status === 'afgewezen'
    const { data, error } = await c.admin.from('pa_clubzaken').update({
      status: b.status, ...(reactie !== null ? { reactie } : {}), afgehandeld_door: klaar ? c.door : null, bijgewerkt_op: nu(),
    }).eq('user_id', c.userId).eq('id', b.id).select('id')
    return error || !data || data.length === 0 ? nee(MISLUKT) : ok()
  },
  async weg(c, b) {
    if (!isId(b.id)) return nee('Onbekende zaak.')
    const { error } = await c.admin.from('pa_clubzaken').delete().eq('user_id', c.userId).eq('id', b.id).eq('status', 'open')
    return error ? nee(MISLUKT) : ok()
  },
}
