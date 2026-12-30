// ─── Personeelsapp, wijzigen: gewerkte uren (SERVER-ONLY) ───
// Alleen aanroepen via `voerUit` (../acties.ts): die controleert eerst de rechten.
// gepland > doorgegeven > goedgekeurd > verwerkt. Elke stap controleert of de
// dienst echt in de vorige stap staat; niets geraakt is een fout, geen succes.

import { isId, leesUren } from '../invoer'
import { isBegonnen } from '../tijd'
import { inStukken } from '../uren'
import { INTUSSEN, LEESFOUT, leesDienstRij, vastTekst } from './dienst'
import { MISLUKT, nee, nu, ok, type Antwoord, type Context, type Handler } from './kern'

/** Hoeveel diensten hooguit in een verzoek; de knop stuurt een langere lijst in stukken. */
export const HOOGSTENS = 500

/** Zet een lijst diensten een stap verder, in stukken: een lange lijst past niet in een adres. */
async function zetAlle(c: Context, ruw: unknown, was: string, naar: Record<string, unknown>): Promise<Antwoord> {
  const ids = Array.isArray(ruw) ? [...new Set(ruw.filter(isId))] : []
  if (ids.length === 0) return nee('Kies eerst de diensten.')
  if (ids.length > HOOGSTENS) return nee(`Hooguit ${HOOGSTENS} diensten per keer.`)
  let aantal = 0
  for (const stuk of inStukken(ids, 100)) {
    const { data, error } = await c.admin.from('pa_diensten').update({ ...naar, bijgewerkt_op: nu() }).eq('user_id', c.userId).in('id', stuk).eq('uur_status', was).select('id')
    if (error) return nee(aantal > 0 ? `Het is halverwege misgegaan: ${aantal} van ${ids.length} gelukt. Probeer het opnieuw voor de rest.` : MISLUKT)
    aantal += data?.length ?? 0
  }
  return aantal > 0 ? ok({ aantal, overgeslagen: ids.length - aantal }) : nee('Deze uren zijn intussen gewijzigd. Vernieuw de pagina.')
}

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
    if (vast) return nee(c.sessie.laag === 'trainer' ? 'Deze uren zijn al goedgekeurd. Klopt er iets niet, vraag het je clubmanager.' : vast)
    if (!isBegonnen(d, new Date())) return nee('Deze dienst is nog niet begonnen. Uren geef je door na je dienst.')
    const { data, error } = await c.admin.from('pa_diensten').update({
      gewerkt_begin: u.waarde.begin, gewerkt_eind: u.waarde.eind, pauze_min: u.waarde.pauzeMin, uren_opmerking: u.waarde.opmerking,
      uur_status: 'doorgegeven', bijgewerkt_op: nu(),
    }).eq('user_id', c.userId).eq('id', d.id).eq('medewerker_id', d.medewerkerId).in('uur_status', ['gepland', 'doorgegeven']).select('id')
    if (error) return nee(MISLUKT)
    return data?.length ? ok() : nee(INTUSSEN)
  },
  /** Terug naar de medewerker met een reden; de tijden blijven staan om te verbeteren. */
  async terugsturen(c, b) {
    if (!isId(b.id)) return nee('Onbekende dienst.')
    const reden = typeof b.reden === 'string' ? b.reden.trim() : ''
    if (reden === '') return nee('Schrijf erbij wat er niet klopt.')
    if (reden.length > 300) return nee('De reden is te lang (hooguit 300 tekens).')
    const { data, error } = await c.admin.from('pa_diensten').update({ uur_status: 'gepland', uren_opmerking: reden, bijgewerkt_op: nu() })
      .eq('user_id', c.userId).eq('id', b.id).eq('uur_status', 'doorgegeven').select('id')
    if (error) return nee(MISLUKT)
    return data?.length ? ok() : nee('Deze uren wachten niet meer op goedkeuring. Vernieuw de pagina.')
  },
  goedkeuren: (c, b) => zetAlle(c, b.ids, 'doorgegeven', { uur_status: 'goedgekeurd', goedgekeurd_door: c.door, goedgekeurd_op: nu() }),
  /** Een stap terug: goedgekeurd (leiding) of verwerkt (alleen de regiomanager). */
  async terug(c, b) {
    if (!isId(b.id)) return nee('Onbekende dienst.')
    const d = await leesDienstRij(c, b.id)
    if (d === 'fout') return nee(LEESFOUT)
    if (d?.uurStatus === 'verwerkt' && c.sessie.laag !== 'regio') return nee('Verwerkte uren kan alleen de regiomanager terugzetten.')
    const naar = d?.uurStatus === 'goedgekeurd' ? { uur_status: 'doorgegeven', goedgekeurd_door: null, goedgekeurd_op: null } : d?.uurStatus === 'verwerkt' ? { uur_status: 'goedgekeurd' } : null
    if (!d || !naar) return nee('Deze uren zijn niet goedgekeurd. Vernieuw de pagina.')
    const { data, error } = await c.admin.from('pa_diensten').update({ ...naar, bijgewerkt_op: nu() }).eq('user_id', c.userId).eq('id', d.id).eq('uur_status', d.uurStatus).select('id')
    if (error) return nee(MISLUKT)
    return data?.length ? ok() : nee(INTUSSEN)
  },
  verwerkt: (c, b) => zetAlle(c, b.ids, 'goedgekeurd', { uur_status: 'verwerkt' }),
}
