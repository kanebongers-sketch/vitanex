// ─── Personeelsapp, wijzigen: gewerkte uren (SERVER-ONLY) ───
// Alleen aanroepen via `voerUit` (../acties.ts): die controleert eerst de rechten.
// gepland > doorgegeven > verwerkt; zonder goedkeuring (besluit Kane 31-12-2026). Elke stap controleert of de
// dienst echt in de vorige stap staat; niets geraakt is een fout, geen succes.

import { isId, leesUren } from '../invoer'
import { inStukken, magDoorgeven } from '../uren'
import { INTUSSEN, LEESFOUT, leesDienstRij, vastTekst } from './dienst'
import { MISLUKT, nee, nu, ok, type Handler } from './kern'

/** Hoeveel diensten hooguit in een verzoek; de knop stuurt een langere lijst in stukken. */
export const HOOGSTENS = 500

export const uren: Record<string, Handler> = {
  /** Gewerkte tijd doorgeven (trainer), namens iemand invoeren of corrigeren (leiding). */
  async doorgeven(c, b) {
    if (!isId(b.id)) return nee('Onbekende dienst.')
    const u = leesUren(b)
    if (!u.ok) return u
    const d = await leesDienstRij(c, b.id)
    if (d === 'fout') return nee(LEESFOUT)
    if (!d || !d.medewerkerId || d.uursoort !== 'werk') return nee('Bij deze dienst kun je geen uren doorgeven.')
    const vast = vastTekst(d)
    if (vast) return nee(c.sessie.laag === 'trainer' ? 'Deze uren zijn al verwerkt. Klopt er iets niet, vraag het je clubmanager.' : vast)
    if (!magDoorgeven(d, new Date())) return nee('Deze dienst moet nog komen. Vanaf een week voor de 16e kun je ook de rest van de periode doorgeven.')
    const { data, error } = await c.admin.from('pa_diensten').update({
      gewerkt_begin: u.waarde.begin, gewerkt_eind: u.waarde.eind, pauze_min: u.waarde.pauzeMin, uren_opmerking: u.waarde.opmerking,
      uur_status: 'doorgegeven', bijgewerkt_op: nu(),
    }).eq('user_id', c.userId).eq('id', d.id).eq('medewerker_id', d.medewerkerId).in('uur_status', ['gepland', 'doorgegeven']).select('id')
    if (error) return nee(MISLUKT)
    return data?.length ? ok() : nee(INTUSSEN)
  },
  /** Verwerkt terugzetten (alleen de regiomanager): daarna kan de medewerker weer verbeteren. */
  async terug(c, b) {
    if (!isId(b.id)) return nee('Onbekende dienst.')
    const { data, error } = await c.admin.from('pa_diensten').update({ uur_status: 'doorgegeven', bijgewerkt_op: nu() })
      .eq('user_id', c.userId).eq('id', b.id).eq('uur_status', 'verwerkt').select('id')
    if (error) return nee(MISLUKT)
    return data?.length ? ok() : nee('Deze uren zijn niet verwerkt. Vernieuw de pagina.')
  },
  /**
   * Doorgegeven uren als verwerkt markeren, in stukken: een lange lijst past niet
   * in een adres. Uren die na het laden van de pagina zijn verbeterd (`gezienOp`)
   * staan niet in de export en gaan dus niet mee.
   */
  async verwerkt(c, b) {
    const ids = Array.isArray(b.ids) ? [...new Set(b.ids.filter(isId))] : []
    if (ids.length === 0) return nee('Kies eerst de diensten.')
    if (ids.length > HOOGSTENS) return nee(`Hooguit ${HOOGSTENS} diensten per keer.`)
    const gezien = typeof b.gezienOp === 'string' ? Date.parse(b.gezienOp) : NaN
    if (Number.isNaN(gezien)) return nee('Vernieuw de pagina en exporteer opnieuw.')
    let aantal = 0
    for (const stuk of inStukken(ids, 100)) {
      const { data, error } = await c.admin.from('pa_diensten').update({ uur_status: 'verwerkt', bijgewerkt_op: nu() })
        .eq('user_id', c.userId).in('id', stuk).eq('uur_status', 'doorgegeven').lte('bijgewerkt_op', new Date(gezien).toISOString()).select('id')
      if (error) return nee(aantal > 0 ? `Het is halverwege misgegaan: ${aantal} van ${ids.length} gelukt. Probeer het opnieuw voor de rest.` : MISLUKT)
      aantal += data?.length ?? 0
    }
    return aantal > 0 ? ok({ aantal, overgeslagen: ids.length - aantal }) : nee('Deze uren zijn intussen gewijzigd. Vernieuw de pagina en exporteer opnieuw.')
  },
}
