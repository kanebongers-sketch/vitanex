// ─── Personeelsapp, wijzigen: gedeeld voor rooster, ruilen en uren (SERVER-ONLY) ───

import { isBezet, bezetTekst, haalBezetting, type Blok } from '../bezet'
import { DIENST_KOLOMMEN, dienstUit, type UrenDienst } from '../rooster-opslag'
import { inStukken, urenVast } from '../uren'
import { nu, type Context } from './kern'

export const LEESFOUT = 'Controleren is niet gelukt. Er is niets gewijzigd, probeer het opnieuw.'
export const INTUSSEN = 'Deze dienst is intussen gewijzigd. Vernieuw de pagina en probeer het opnieuw.'

/** De gewerkte tijden horen niet meer bij deze dienst: terug naar gepland. */
export const ZONDER_UREN = { uur_status: 'gepland', gewerkt_begin: null, gewerkt_eind: null, pauze_min: 0, uren_opmerking: null }

/** De dienst zoals hij nu in de database staat; null = er niet, 'fout' = lezen mislukt. */
export async function leesDienstRij(c: Context, id: string): Promise<UrenDienst | null | 'fout'> {
  const { data, error } = await c.admin.from('pa_diensten').select(DIENST_KOLOMMEN).eq('user_id', c.userId).eq('id', id).maybeSingle()
  if (error) return 'fout'
  return data ? dienstUit(data as Record<string, unknown>) : null
}

/** Waarom deze dienst vastligt, of null als wijzigen mag. */
export function vastTekst(d: Pick<UrenDienst, 'uurStatus'>): string | null {
  return urenVast(d) ? 'De uren van deze dienst zijn al verwerkt. Laat de regiomanager ze eerst terugzetten bij Uren.' : null
}

/** Kan deze medewerker al deze blokken doen? Geeft de foutzin, of null als het past. */
export async function bezetFout(c: Context, blokken: readonly Blok[]): Promise<string | null> {
  if (blokken.length === 0) return null
  const bezetting = await haalBezetting(c.admin, c.userId, blokken.map((b) => b.medewerkerId), blokken.map((b) => b.datum))
  if (!bezetting) return LEESFOUT
  const botst = blokken.find((b) => isBezet(b, bezetting))
  return botst ? bezetTekst(botst.datum) : null
}

/**
 * Lopende ruilverzoeken bij deze diensten vervallen, want de dienst is van
 * iemand anders of weg. Lukt dit niet, dan blijft het verzoek onzichtbaar en
 * onbruikbaar (`ruilbaar` controleert de persoon); daarom alleen in het logboek van de server.
 */
export async function vervalRuilen(c: Context, dienstIds: readonly string[]): Promise<void> {
  for (const ids of inStukken(dienstIds, 100)) {
    const { error } = await c.admin.from('pa_ruilverzoeken').update({ status: 'ingetrokken', bijgewerkt_op: nu() })
      .eq('user_id', c.userId).in('dienst_id', ids).in('status', ['open', 'overgenomen'])
    if (error) console.error('[personeel-rooster] ruilverzoeken laten vervallen mislukt')
  }
}
