// ─── Personeelsapp, wijzigen: ziek en verlof (SERVER-ONLY) ───
// Alleen aanroepen via `voerUit` (../acties.ts): die controleert eerst de rechten.
// Ziek melden is altijd bellen; alleen de leiding voert het in (poort.ts).

import { zichtbareVestigingen } from '../afscherming'
import { laatsteZiektedag } from '../afwezig'
import { isId, leesAfwezig, type AfwezigInvoer } from '../invoer'
import { isDatum, nlDelen, plusDagen } from '../tijd'
import { LEESFOUT, ZONDER_UREN, vervalRuilen } from './dienst'
import { MISLUKT, medewerkerBestaat, nee, nu, ok, type Antwoord, type Context, type Handler } from './kern'

/**
 * De geplande diensten van iemand openen, in elke club. Zonder `tot` alle
 * diensten vanaf `van`. Doorgegeven uren van vandaag of eerder zijn echt gewerkt
 * en blijven staan; uren die vooraf zijn doorgegeven vervallen. Geeft het aantal
 * in de eigen clubs, of null als het niet lukte.
 */
async function openDiensten(c: Context, medewerkerId: string, van: string, tot: string | null): Promise<number | null> {
  const zetOpen = (status: 'gepland' | 'doorgegeven', vanaf: string) => {
    const q = c.admin.from('pa_diensten').update({ medewerker_id: null, ...ZONDER_UREN, bijgewerkt_op: nu() })
      .eq('user_id', c.userId).eq('medewerker_id', medewerkerId).eq('soort', 'werk').eq('uur_status', status).gte('datum', vanaf)
    return (tot ? q.lte('datum', tot) : q).select('id, vestiging')
  }
  const morgen = plusDagen(nlDelen(new Date()).datum, 1)
  const gedaan = await Promise.all([zetOpen('gepland', van), zetOpen('doorgegeven', van > morgen ? van : morgen)])
  if (gedaan.some((g) => g.error || !g.data)) return null
  const rijen = gedaan.flatMap((g) => g.data as { id: string; vestiging: string }[])
  await vervalRuilen(c, rijen.map((d) => d.id))
  const eigen: readonly string[] = zichtbareVestigingen(c.sessie)
  return rijen.filter((d) => eigen.includes(d.vestiging)).length
}

/** De melding staat er al; lukt het openen niet, dan is dat een fout die in beeld blijft. */
async function metOpenDiensten(c: Context, medewerkerId: string, van: string, tot: string | null): Promise<Antwoord> {
  const open = await openDiensten(c, medewerkerId, van, tot)
  return open === null ? nee('De melding is opgeslagen, maar de diensten konden niet open gezet worden. Doe dat zelf in het rooster.') : ok({ open })
}

/** Loopt er al een melding of aanvraag van dezelfde soort in deze periode? */
async function alGemeld(c: Context, a: AfwezigInvoer): Promise<boolean | null> {
  const basis = () => c.admin.from('pa_afwezigheid').select('id, van').eq('user_id', c.userId).eq('medewerker_id', a.medewerkerId).eq('soort', a.soort)
  const [metEind, zonderEind] = await Promise.all([
    basis().in('status', ['gemeld', 'aangevraagd', 'goedgekeurd', 'beter']).gte('tot', a.van),
    basis().eq('status', 'gemeld').is('tot', null),
  ])
  if (metEind.error || zonderEind.error) return null
  const eind = a.tot
  return [...(metEind.data ?? []), ...(zonderEind.data ?? [])].some((r) => eind === null || (r as { van: string }).van <= eind)
}

interface Gewijzigd { medewerker_id: string; van: string; tot: string | null }

export const afwezig: Record<string, Handler> = {
  async melden(c, b) {
    const a = leesAfwezig(b)
    if (!a.ok) return a
    const { medewerkerId, soort, van, tot, opmerking } = a.waarde
    if (!(await medewerkerBestaat(c, medewerkerId))) return nee('Onbekende medewerker.')
    const dubbel = await alGemeld(c, a.waarde)
    if (dubbel === null) return nee(LEESFOUT)
    if (dubbel) return nee(soort === 'ziek' ? 'Deze medewerker staat in die periode al ziek gemeld.' : 'Er staat in die periode al een verlofaanvraag of verlof.')
    const { error } = await c.admin.from('pa_afwezigheid').insert({
      user_id: c.userId, medewerker_id: medewerkerId, soort, van, tot, status: soort === 'ziek' ? 'gemeld' : 'aangevraagd', opmerking,
    })
    if (error) return nee(MISLUKT)
    return soort === 'ziek' ? metOpenDiensten(c, medewerkerId, van, tot) : ok()
  },
  /** Beter: `datum` is de eerste dag dat iemand weer kan werken. */
  async beter(c, b) {
    if (!isId(b.id) || !isDatum(b.datum)) return nee('Kies de dag dat iemand weer beter is.')
    const { data, error } = await c.admin.from('pa_afwezigheid').select('van').eq('user_id', c.userId).eq('id', b.id).eq('soort', 'ziek').eq('status', 'gemeld').maybeSingle()
    if (error) return nee(LEESFOUT)
    const van = (data as { van: string } | null)?.van
    if (!van) return nee('Deze ziekmelding is al afgesloten. Vernieuw de pagina.')
    if (b.datum < van) return nee('Beter worden kan niet voor de eerste ziektedag.')
    const { data: na, error: fout } = await c.admin.from('pa_afwezigheid').update({ status: 'beter', tot: laatsteZiektedag(van, b.datum), behandeld_door: c.door, bijgewerkt_op: nu() })
      .eq('user_id', c.userId).eq('id', b.id).eq('status', 'gemeld').select('medewerker_id, van, tot')
    if (fout) return nee(MISLUKT)
    const r = (na ?? [])[0] as Gewijzigd | undefined
    // Duurde het langer dan eerst gemeld, dan moeten ook die dagen nog open.
    return r ? metOpenDiensten(c, r.medewerker_id, r.van, r.tot) : nee('Deze ziekmelding is al afgesloten. Vernieuw de pagina.')
  },
  async beslis(c, b) {
    if (!isId(b.id)) return nee('Onbekende aanvraag.')
    const { data, error } = await c.admin.from('pa_afwezigheid').update({ status: b.goed === true ? 'goedgekeurd' : 'afgewezen', behandeld_door: c.door, bijgewerkt_op: nu() })
      .eq('user_id', c.userId).eq('id', b.id).eq('soort', 'verlof').eq('status', 'aangevraagd').select('medewerker_id, van, tot')
    if (error) return nee(MISLUKT)
    const r = (data ?? [])[0] as Gewijzigd | undefined
    if (!r) return nee('Deze aanvraag is al beslist of ingetrokken. Vernieuw de pagina.')
    return b.goed === true ? metOpenDiensten(c, r.medewerker_id, r.van, r.tot) : ok()
  },
  /** De aanvrager trekt het verlof in zolang niemand heeft beslist. */
  async intrekken(c, b) {
    if (!isId(b.id)) return nee('Onbekende aanvraag.')
    const { data, error } = await c.admin.from('pa_afwezigheid').delete().eq('user_id', c.userId).eq('id', b.id).eq('soort', 'verlof').eq('status', 'aangevraagd').select('id')
    if (error) return nee(MISLUKT)
    return data?.length ? ok() : nee('Hier is al over beslist. Overleg met je clubmanager.')
  },
  /** Goedgekeurd verlof gaat toch niet door; de diensten die open staan blijven open. */
  async annuleer(c, b) {
    if (!isId(b.id)) return nee('Onbekend verlof.')
    const { data, error } = await c.admin.from('pa_afwezigheid').update({ status: 'afgewezen', behandeld_door: c.door, bijgewerkt_op: nu() })
      .eq('user_id', c.userId).eq('id', b.id).eq('soort', 'verlof').eq('status', 'goedgekeurd').select('id')
    if (error) return nee(MISLUKT)
    return data?.length ? ok() : nee('Dit verlof is al geannuleerd. Vernieuw de pagina.')
  },
  /** Een ziekmelding die niet klopt helemaal weghalen (gezondheidsgegeven, dus geen restant bewaren). */
  async ziekWeg(c, b) {
    if (!isId(b.id)) return nee('Onbekende ziekmelding.')
    const { data, error } = await c.admin.from('pa_afwezigheid').delete().eq('user_id', c.userId).eq('id', b.id).eq('soort', 'ziek').select('id')
    if (error) return nee(MISLUKT)
    return data?.length ? ok() : nee('Deze ziekmelding is al weg.')
  },
}
