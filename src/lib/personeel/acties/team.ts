// ─── Personeelsapp, wijzigen: het team (SERVER-ONLY) ───
// Alleen aanroepen via `voerUit` (../acties.ts): die controleert eerst de rechten.

import { inlogVast, isId, leesMedewerker, type Uitkomst } from '../invoer'
import { dagSleutelNl } from '@/lib/lifeos/leads/leads'
import { bestaandAccount } from '../accounts'
import { stuurAdresMelding } from '../inlog-mail'
import { isBegonnen } from '../tijd'
import { inStukken } from '../uren'
import { DIENST_KOLOMMEN, dienstUit } from '../rooster-opslag'
import { ZONDER_UREN, vervalRuilen } from './dienst'
import { MISLUKT, nee, nu, ok, type Context, type Handler } from './kern'

/** Een dubbel e-mailadres (de inlognaam) krijgt een eigen melding; een club hoort niet wie er elders werkt. */
const reden = (c: Context, e: { code?: string }): string =>
  e.code !== '23505' ? MISLUKT : c.sessie.laag === 'regio' ? 'Iemand anders heeft dit e-mailadres al.' : 'Dit e-mailadres kan niet. Controleer het of vraag de regiomanager.'

/** De geplande diensten die nog moeten beginnen; ook met uren die vooraf zijn doorgegeven. Wat al begonnen is blijft op naam voor de uren. */
async function openToekomst(c: Context, medewerkerId: string): Promise<boolean> {
  const { data, error } = await c.admin.from('pa_diensten').select(DIENST_KOLOMMEN)
    .eq('user_id', c.userId).eq('medewerker_id', medewerkerId).gte('datum', dagSleutelNl(new Date())).neq('uur_status', 'verwerkt')
  if (error) return false
  const ids = ((data ?? []) as unknown as Record<string, unknown>[]).flatMap((r) => dienstUit(r) ?? []).filter((d) => !isBegonnen(d, new Date())).map((d) => d.id)
  for (const stuk of inStukken(ids, 100)) {
    const { error: f } = await c.admin.from('pa_diensten').update({ medewerker_id: null, ...ZONDER_UREN, bijgewerkt_op: nu() }).eq('user_id', c.userId).in('id', stuk).neq('uur_status', 'verwerkt')
    if (f) return false
  }
  await vervalRuilen(c, ids)
  return true
}

export const team: Record<string, Handler> = {
  async nieuw(c, b) {
    const m = leesMedewerker(b)
    if (!m.ok) return m
    const { error } = await c.admin.from('pa_medewerkers').insert({ user_id: c.userId, ...medewerkerRij(m.waarde) })
    return error ? nee(reden(c, error)) : ok()
  },
  async wijzig(c, b) {
    if (!isId(b.id)) return nee('Onbekende medewerker.')
    const m = leesMedewerker(b)
    if (!m.ok) return m
    const [{ data: was, error: f }, account] = await Promise.all([
      c.admin.from('pa_medewerkers').select('email, laag').eq('user_id', c.userId).eq('id', b.id).maybeSingle(),
      bestaandAccount(c.admin, c.userId, { medewerkerId: b.id }),
    ])
    if (f || account === 'db') return nee(MISLUKT)
    if (!was) return nee('Deze medewerker bestaat niet meer.')
    const oud = was as { email: string | null; laag: string }
    const anderAdres = (oud.email ?? null) !== m.waarde.email
    // Wie het adres of de functie van een account bepaalt, kan erin. Dat doet alleen de regiomanager.
    if (c.sessie.laag !== 'regio' && (anderAdres || oud.laag !== m.waarde.laag) && inlogVast(oud, account !== null)) {
      return nee('Het e-mailadres en de functie van iemand met een account wijzigt alleen de regiomanager.')
    }
    const { data, error } = await c.admin.from('pa_medewerkers').update({ ...medewerkerRij(m.waarde), bijgewerkt_op: nu() }).eq('user_id', c.userId).eq('id', b.id).select('id')
    if (error) return nee(reden(c, error))
    if (data?.length !== 1) return nee('Deze medewerker bestaat niet meer.')
    if (anderAdres && account && oud.email) await stuurAdresMelding(oud.email, m.waarde.naam)
    return ok()
  },
  /** Uit dienst: niet meer in te plannen; geplande diensten vanaf vandaag worden open. */
  async uitDienst(c, b) {
    if (!isId(b.id)) return nee('Onbekende medewerker.')
    const { data, error } = await c.admin.from('pa_medewerkers').update({ actief: false, bijgewerkt_op: nu() }).eq('user_id', c.userId).eq('id', b.id).select('id')
    if (error) return nee(MISLUKT)
    if (data?.length !== 1) return nee('Deze medewerker bestaat niet meer.')
    return (await openToekomst(c, b.id)) ? ok() : nee('De medewerker is uit dienst, maar de geplande diensten staan nog op naam. Zet ze in het rooster open.')
  },
}

function medewerkerRij(m: ReturnType<typeof leesMedewerker> extends Uitkomst<infer T> ? T : never) {
  return { naam: m.naam, email: m.email, telefoon: m.telefoon, laag: m.laag, vestigingen: m.vestigingen, kleur: m.kleur, contracturen: m.contracturen }
}
