// ─── Personeelsapp, wijzigen: clubzaken (SERVER-ONLY) ───
// Alleen aanroepen via `voerUit` (../acties.ts): die controleert eerst de rechten.

import { isId } from '../invoer'
import { MAX_PER_DAG, isDubbel, isStatus, leesClubzaak, leesRoute, type ClubzaakInvoer } from '../clubzaken'
import { mailClubzaak, type MailStand } from '../clubzaak-mail'
import { nlDelen, nlNaarUtc } from '../tijd'
import { MISLUKT, nee, nu, ok, type Context, type Handler } from './kern'

/** Mag deze zaak erbij? Een foutzin, 'dubbel' (net al opgeslagen) of null = ja. */
async function controleer(c: Context, z: ClubzaakInvoer): Promise<string | null> {
  const nuNl = new Date()
  const { data, error } = await c.admin.from('pa_clubzaken').select('soort, titel, omschrijving, bedrag_cent, door, aangemaakt_op')
    .eq('user_id', c.userId).eq('vestiging', z.vestiging).gte('aangemaakt_op', nlNaarUtc(nlDelen(nuNl).datum, '00:00').toISOString()).limit(MAX_PER_DAG + 1)
  if (error || !data) return MISLUKT
  if ((data as Record<string, unknown>[]).some((r) => isDubbel(r, z, c.door, nuNl.getTime()))) return 'dubbel'
  return data.length >= MAX_PER_DAG ? `Er zijn vandaag al ${MAX_PER_DAG} zaken gemeld voor deze club. Bel de regiomanager als het niet kan wachten.` : null
}

/** De zaak staat al opgeslagen: een fout hier is alleen een gemiste mail, en dat meldt de app. */
async function mail(c: Context, z: ClubzaakInvoer): Promise<MailStand> {
  const { data, error } = await c.admin.from('pa_clubzaak_routes').select('emails').eq('user_id', c.userId).eq('soort', z.soort).maybeSingle()
  if (error) return 'mislukt'
  const emails = (data as { emails?: unknown } | null)?.emails
  return mailClubzaak(z, c.door, Array.isArray(emails) ? emails.map(String) : [])
}

export const clubzaken: Record<string, Handler> = {
  async nieuw(c, b) {
    const z = leesClubzaak(b)
    if (!z.ok) return z
    const v = z.waarde
    const bezwaar = await controleer(c, v)
    if (bezwaar === 'dubbel') return ok({ dubbel: true })
    if (bezwaar) return nee(bezwaar)
    const { error } = await c.admin.from('pa_clubzaken').insert({
      user_id: c.userId, vestiging: v.vestiging, soort: v.soort, titel: v.titel, omschrijving: v.omschrijving,
      bedrag_cent: v.bedragCent, datum: v.datum, urgent: v.urgent, door: c.door,
    })
    return error ? nee(MISLUKT) : ok({ mail: await mail(c, v) })
  },
  /** Regiomanager: wie deze soort afhandelt en welke adressen een mail krijgen. */
  async route(c, b) {
    const r = leesRoute(b)
    if (!r.ok) return r
    const ids = r.waarde.behandelaars
    if (ids.length > 0) {
      const { data, error: f } = await c.admin.from('pa_medewerkers').select('id').eq('user_id', c.userId).eq('actief', true).in('id', ids)
      if (f) return nee(MISLUKT)
      if ((data ?? []).length !== ids.length) return nee('Een van de behandelaars is niet meer in dienst. Vernieuw de pagina.')
    }
    const { error } = await c.admin.from('pa_clubzaak_routes').upsert({
      user_id: c.userId, soort: r.waarde.soort, behandelaars: ids, emails: r.waarde.emails, bijgewerkt_door: c.door, bijgewerkt_op: nu(),
    })
    return error ? nee(MISLUKT) : ok()
  },
  /** Regiomanager of behandelaar: status zetten (ook heropenen), met een korte reactie voor de melder. */
  async status(c, b) {
    if (!isId(b.id) || !isStatus(b.status)) return nee('Onbekende zaak.')
    const reactie = typeof b.reactie === 'string' && b.reactie.trim() ? b.reactie.trim().slice(0, 1000) : null
    const klaar = b.status === 'klaar' || b.status === 'afgewezen'
    const { data, error } = await c.admin.from('pa_clubzaken').update({
      status: b.status, ...(reactie !== null ? { reactie } : {}), afgehandeld_door: klaar ? c.door : null, bijgewerkt_op: nu(),
    }).eq('user_id', c.userId).eq('id', b.id).select('id')
    if (error) return nee(MISLUKT)
    return data?.length === 1 ? ok() : nee('Deze zaak bestaat niet meer. Vernieuw de pagina.')
  },
  async weg(c, b) {
    if (!isId(b.id)) return nee('Onbekende zaak.')
    const { data, error } = await c.admin.from('pa_clubzaken').delete().eq('user_id', c.userId).eq('id', b.id).eq('status', 'open').select('id')
    if (error) return nee(MISLUKT)
    return data?.length === 1 ? ok() : nee('Deze zaak is al opgepakt of verwijderd. Vernieuw de pagina.')
  },
}
