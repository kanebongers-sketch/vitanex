// ─── Personeelsapp, wijzigen: een dienst ruilen (SERVER-ONLY) ───
// Aanbieden (eigen dienst), overnemen (collega van de club), beslissen (de
// leiding) en intrekken. Elke stap is een voorwaardelijke update met controle
// op het aantal rijen: van twee mensen tegelijk wint er precies een.

import { isId } from '../invoer'
import type { UrenDienst } from '../rooster-opslag'
import { ruilUit, ruilbaar, type Ruil } from '../ruil-opslag'
import { LEESFOUT, ZONDER_UREN, bezetFout, leesDienstRij, vervalRuilen } from './dienst'
import { MISLUKT, medewerkerBestaat, nee, nu, ok, type Context, type Handler } from './kern'

const VERVALLEN = 'Deze ruil is vervallen: de dienst is gewijzigd, al begonnen of niet meer van deze persoon.'

/** Het lopende verzoek met een dienst die nog te ruilen is, of de foutzin. */
async function leesRuil(c: Context, id: string): Promise<{ ruil: Ruil; dienst: UrenDienst } | string> {
  const { data, error } = await c.admin.from('pa_ruilverzoeken').select('id, dienst_id, van_medewerker, naar_medewerker, status, opmerking').eq('user_id', c.userId).eq('id', id).maybeSingle()
  if (error) return LEESFOUT
  const ruil = data ? ruilUit(data as Record<string, unknown>) : null
  if (!ruil) return 'Deze ruil is al afgehandeld of ingetrokken.'
  const dienst = await leesDienstRij(c, ruil.dienstId)
  if (dienst === 'fout') return LEESFOUT
  return dienst && ruilbaar(dienst, ruil.van, new Date()) ? { ruil, dienst } : VERVALLEN
}

const blok = (d: UrenDienst, medewerkerId: string) => ({ id: d.id, medewerkerId, datum: d.datum, begin: d.begin, eind: d.eind })

/** Zet de status alleen als hij nog een van `was` is; true = precies deze oproep deed het. */
async function zet(c: Context, id: string, was: readonly Ruil['status'][], naar: Record<string, unknown>): Promise<boolean | 'fout'> {
  const { data, error } = await c.admin.from('pa_ruilverzoeken').update({ ...naar, bijgewerkt_op: nu() }).eq('user_id', c.userId).eq('id', id).in('status', was).select('id')
  return error ? 'fout' : Boolean(data?.length)
}

/** De dienst overzetten; het verzoek is dan al geclaimd en gaat terug als het niet lukt. */
async function zetOver(c: Context, r: Ruil, naar: string): Promise<string | null> {
  const { data, error } = await c.admin.from('pa_diensten').update({ medewerker_id: naar, ...ZONDER_UREN, bijgewerkt_op: nu() })
    .eq('user_id', c.userId).eq('id', r.dienstId).eq('medewerker_id', r.van).neq('uur_status', 'verwerkt').select('id')
  if (!error && data?.length) return null
  const { error: terug } = await c.admin.from('pa_ruilverzoeken').update({ status: error ? 'overgenomen' : 'ingetrokken', bijgewerkt_op: nu() }).eq('user_id', c.userId).eq('id', r.id)
  if (terug) console.error('[personeel-ruilen] verzoek terugzetten mislukt', r.id)
  return error ? MISLUKT : VERVALLEN
}

export const ruilen: Record<string, Handler> = {
  /** De eigen dienst aanbieden; iedereen van de club mag hem overnemen. */
  async ruilAanbieden(c, b) {
    if (!isId(b.dienstId) || !isId(b.medewerkerId)) return nee('Onbekende dienst.')
    const d = await leesDienstRij(c, b.dienstId)
    if (d === 'fout') return nee(LEESFOUT)
    if (!d || d.medewerkerId !== b.medewerkerId) return nee('Dit is niet jouw dienst.')
    if (!ruilbaar(d, b.medewerkerId, new Date())) return nee('Deze dienst is al begonnen of verwerkt. Ruilen kan niet meer.')
    const { data, error: leesfout } = await c.admin.from('pa_ruilverzoeken').select('id, van_medewerker').eq('user_id', c.userId).eq('dienst_id', d.id).in('status', ['open', 'overgenomen'])
    if (leesfout) return nee(LEESFOUT)
    const lopend = (data ?? []) as { van_medewerker: string }[]
    if (lopend.some((r) => r.van_medewerker === b.medewerkerId)) return nee('Je hebt deze dienst al aangeboden.')
    // Een verzoek van iemand die de dienst niet meer heeft.
    if (lopend.length > 0) await vervalRuilen(c, [d.id])
    const opmerking = typeof b.opmerking === 'string' ? b.opmerking.trim().slice(0, 300) || null : null
    const { error } = await c.admin.from('pa_ruilverzoeken').insert({ user_id: c.userId, dienst_id: d.id, van_medewerker: b.medewerkerId, status: 'open', opmerking })
    return error ? nee(MISLUKT) : ok()
  },
  async ruilOvernemen(c, b) {
    if (!isId(b.id) || !isId(b.medewerkerId)) return nee('Onbekend verzoek.')
    if (!(await medewerkerBestaat(c, b.medewerkerId))) return nee('Onbekende medewerker.')
    const r = await leesRuil(c, b.id)
    if (typeof r === 'string') return nee(r)
    if (r.ruil.van === b.medewerkerId) return nee('Dit is je eigen dienst. Trek het aanbod in als je hem toch zelf doet.')
    if (r.ruil.status !== 'open') return nee('Deze ruil is al door iemand anders opgepakt.')
    const fout = await bezetFout(c, [blok(r.dienst, b.medewerkerId)])
    if (fout) return nee(fout)
    const gelukt = await zet(c, r.ruil.id, ['open'], { status: 'overgenomen', naar_medewerker: b.medewerkerId })
    if (gelukt === 'fout') return nee(MISLUKT)
    return gelukt ? ok() : nee('Deze ruil is al door iemand anders opgepakt.')
  },
  /** De leiding keurt de ruil goed (de dienst gaat naar de collega) of wijst hem af. */
  async ruilBeslis(c, b) {
    if (!isId(b.id)) return nee('Onbekend verzoek.')
    const al = 'Deze ruil is al afgehandeld of ingetrokken.'
    if (b.goed !== true) {
      const gelukt = await zet(c, b.id, ['open', 'overgenomen'], { status: 'afgewezen' })
      return gelukt === 'fout' ? nee(MISLUKT) : gelukt ? ok() : nee(al)
    }
    const r = await leesRuil(c, b.id)
    if (typeof r === 'string') return nee(r)
    const naar = r.ruil.naar
    if (r.ruil.status !== 'overgenomen' || !naar) return nee('Nog niemand heeft deze dienst overgenomen.')
    if (!(await medewerkerBestaat(c, naar))) return nee('Deze collega is niet meer in dienst.')
    const fout = await bezetFout(c, [blok(r.dienst, naar)])
    if (fout) return nee(fout)
    // Eerst het verzoek claimen, dan pas de dienst: twee managers tegelijk kan niet.
    const gelukt = await zet(c, r.ruil.id, ['overgenomen'], { status: 'goedgekeurd' })
    if (gelukt === 'fout') return nee(MISLUKT)
    if (!gelukt) return nee(al)
    const mis = await zetOver(c, r.ruil, naar)
    return mis ? nee(mis) : ok()
  },
  /** Wie aanbood bedenkt zich; kan tot de leiding heeft beslist. */
  async ruilIntrekken(c, b) {
    if (!isId(b.id)) return nee('Onbekend verzoek.')
    const gelukt = await zet(c, b.id, ['open', 'overgenomen'], { status: 'ingetrokken' })
    if (gelukt === 'fout') return nee(MISLUKT)
    return gelukt ? ok() : nee('Over deze ruil is al beslist. Overleg met je clubmanager.')
  },
}
