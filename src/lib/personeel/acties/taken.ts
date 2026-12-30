// ─── Personeelsapp, wijzigen: taken en poetsrooster (SERVER-ONLY) ───
// Alleen aanroepen via `voerUit` (../acties.ts): die controleert eerst de rechten.

import { isId, leesTaak } from '../invoer'
import { dagenVanWeek, isDatum, maandagVan } from '../tijd'
import { afsluitStand, takenVanVandaag } from '../taken'
import { haalAfvinkingen, haalTaken } from '../taken-opslag'
import { isVestiging } from '../vestigingen'
import { dagSleutelNl } from '@/lib/lifeos/leads/leads'
import { MISLUKT, medewerkerBestaat, nee, nu, ok, type Handler } from './kern'

export const taken: Record<string, Handler> = {
  async nieuw(c, b) {
    const t = leesTaak(b)
    if (!t.ok) return t
    const { error } = await c.admin.from('pa_taken').insert({
      user_id: c.userId, vestiging: t.waarde.vestiging, titel: t.waarde.titel, uitleg: t.waarde.uitleg, soort: t.waarde.soort,
      dagen: t.waarde.dagen, min_per_week: t.waarde.minPerWeek, indien_nodig: t.waarde.indienNodig, moment: t.waarde.moment, volgorde: Date.now() % 1_000_000_000, aangemaakt_door: c.door,
    })
    return error ? nee(MISLUKT) : ok()
  },
  async wijzig(c, b) {
    if (!isId(b.id)) return nee('Onbekende taak.')
    const t = leesTaak(b)
    if (!t.ok) return t
    const { error } = await c.admin.from('pa_taken').update({
      vestiging: t.waarde.vestiging, titel: t.waarde.titel, uitleg: t.waarde.uitleg, soort: t.waarde.soort, dagen: t.waarde.dagen, min_per_week: t.waarde.minPerWeek, indien_nodig: t.waarde.indienNodig, moment: t.waarde.moment,
    }).eq('user_id', c.userId).eq('id', b.id)
    return error ? nee(MISLUKT) : ok()
  },
  async weg(c, b) {
    if (!isId(b.id)) return nee('Onbekende taak.')
    // Niet wissen: de afvinkgeschiedenis blijft kloppen.
    const { error } = await c.admin.from('pa_taken').update({ actief: false }).eq('user_id', c.userId).eq('id', b.id)
    return error ? nee(MISLUKT) : ok()
  },
  async afvinken(c, b) {
    if (!isId(b.taakId) || !isDatum(b.datum)) return nee('Onbekende taak.')
    if (b.datum > dagSleutelNl(new Date())) return nee('Een dag in de toekomst kun je nog niet afvinken.')
    const { data: taak } = await c.admin.from('pa_taken').select('id').eq('user_id', c.userId).eq('id', b.taakId).maybeSingle()
    if (!taak) return nee('Onbekende taak.')
    if (b.gedaan === false) {
      const { error } = await c.admin.from('pa_taak_afvink').delete().eq('user_id', c.userId).eq('taak_id', b.taakId).eq('datum', b.datum)
      return error ? nee(MISLUKT) : ok()
    }
    const mw = isId(b.medewerkerId) && (await medewerkerBestaat(c, b.medewerkerId)) ? b.medewerkerId : null
    const door = typeof b.naam === 'string' && b.naam.trim() ? b.naam.trim().slice(0, 60) : c.door
    const gedaanOp = nu()
    const { error } = await c.admin.from('pa_taak_afvink').upsert({ taak_id: b.taakId, datum: b.datum, user_id: c.userId, medewerker_id: mw, door, gedaan_op: gedaanOp })
    return error ? nee(MISLUKT) : ok({ door, gedaanOp, medewerkerId: mw })
  },
  /** Een notitie bij de taken van een dag ("koffieautomaat leeg"). */
  async notitie(c, b) {
    if (!isVestiging(b.vestiging) || !isDatum(b.datum)) return nee('Kies een vestiging en dag.')
    const tekst = typeof b.tekst === 'string' ? b.tekst.trim() : ''
    if (!tekst || tekst.length > 500) return nee('Schrijf een notitie van hooguit 500 tekens.')
    const door = typeof b.naam === 'string' && b.naam.trim() ? b.naam.trim().slice(0, 60) : c.door
    const { error } = await c.admin.from('pa_taak_notities').insert({ user_id: c.userId, vestiging: b.vestiging, datum: b.datum, tekst, door })
    return error ? nee(MISLUKT) : ok()
  },
  async notitieWeg(c, b) {
    if (!isId(b.id)) return nee('Onbekende notitie.')
    const { error } = await c.admin.from('pa_taak_notities').delete().eq('user_id', c.userId).eq('id', b.id)
    return error ? nee(MISLUKT) : ok()
  },
  /** Afsluitronde klaar: wie, hoe laat en hoeveel afsluittaken er nog open stonden (de server telt zelf). */
  async afsluitronde(c, b) {
    if (!isVestiging(b.vestiging)) return nee('Kies een vestiging.')
    const door = typeof b.naam === 'string' && b.naam.trim() ? b.naam.trim().slice(0, 60) : null
    if (!door) return nee('Kies eerst wie er afsluit.')
    const vandaag = dagSleutelNl(new Date())
    const dagen = dagenVanWeek(maandagVan(vandaag))
    const lijst = await haalTaken(c.admin, c.userId, b.vestiging)
    const vinkjes = lijst ? await haalAfvinkingen(c.admin, c.userId, lijst, dagen[0], dagen[6]) : null
    if (!lijst || !vinkjes) return nee(MISLUKT)
    const stand = afsluitStand(takenVanVandaag(lijst, vinkjes, dagen, vandaag))
    const mw = isId(b.medewerkerId) && (await medewerkerBestaat(c, b.medewerkerId)) ? b.medewerkerId : null
    const op = nu()
    const { error } = await c.admin.from('pa_afsluitrondes').upsert(
      { user_id: c.userId, vestiging: b.vestiging, datum: vandaag, door, medewerker_id: mw, open_taken: stand.totaal - stand.klaar, op },
      { onConflict: 'user_id,vestiging,datum' },
    )
    return error ? nee(MISLUKT) : ok({ door, op, openTaken: stand.totaal - stand.klaar })
  },
}
