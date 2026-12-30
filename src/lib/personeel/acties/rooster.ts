// ─── Personeelsapp, wijzigen: het rooster (SERVER-ONLY) ───
// Alleen aanroepen via `voerUit` (../acties.ts): die controleert eerst de rechten.
// Ruilen staat in `ruilen.ts`, een week kopiëren in `week-kopie.ts`.

import { isId, leesDienst, leesNotitie, type DienstInvoer } from '../invoer'
import type { UrenDienst } from '../rooster-opslag'
import { isBegonnen, plusDagen } from '../tijd'
import { INTUSSEN, LEESFOUT, bezetFout, leesDienstRij, vastTekst, vervalRuilen } from './dienst'
import { MISLUKT, medewerkerBestaat, nee, nu, ok, type Handler } from './kern'
import { ruilen } from './ruilen'
import { kopieerWeek } from './week-kopie'

/** De gewerkte tijden horen niet meer bij deze dienst: terug naar gepland. */
const ZONDER_UREN = { uur_status: 'gepland', gewerkt_begin: null, gewerkt_eind: null, pauze_min: 0, uren_opmerking: null }

function watVerandert(oud: UrenDienst, nieuw: DienstInvoer) {
  const persoon = oud.medewerkerId !== nieuw.medewerkerId
  return { persoon, moment: persoon || oud.datum !== nieuw.datum || oud.begin !== nieuw.begin || oud.eind !== nieuw.eind }
}

export const rooster: Record<string, Handler> = {
  ...ruilen,
  kopieerWeek,
  async nieuw(c, b) {
    const d = leesDienst(b)
    if (!d.ok) return d
    const { medewerkerId, datum, begin, eind, vestiging, notitie } = d.waarde
    if (!(await medewerkerBestaat(c, medewerkerId))) return nee('Onbekende medewerker.')
    const weken = Math.min(Math.max(Math.floor(Number(b.weken)) || 1, 1), 12)
    const dagen = Array.from({ length: weken }, (_, i) => plusDagen(datum, i * 7))
    if (medewerkerId) {
      const fout = await bezetFout(c, dagen.map((dag) => ({ id: null, medewerkerId, datum: dag, begin, eind })))
      if (fout) return nee(fout)
    }
    const { error } = await c.admin.from('pa_diensten').insert(dagen.map((dag) => ({ user_id: c.userId, vestiging, datum: dag, begin, eind, medewerker_id: medewerkerId, notitie })))
    return error ? nee(MISLUKT) : ok({ aantal: dagen.length })
  },
  async wijzig(c, b) {
    if (!isId(b.id)) return nee('Onbekende dienst.')
    const d = leesDienst(b)
    if (!d.ok) return d
    const oud = await leesDienstRij(c, b.id)
    if (oud === 'fout') return nee(LEESFOUT)
    if (!oud) return nee('Onbekende dienst.')
    const vast = vastTekst(oud)
    if (vast) return nee(vast)
    const { medewerkerId, datum, begin, eind, vestiging, notitie } = d.waarde
    const anders = watVerandert(oud, d.waarde)
    if (anders.persoon && !(await medewerkerBestaat(c, medewerkerId))) return nee('Onbekende medewerker.')
    if (medewerkerId && anders.moment) {
      const fout = await bezetFout(c, [{ id: oud.id, medewerkerId, datum, begin, eind }])
      if (fout) return nee(fout)
    }
    const q = c.admin.from('pa_diensten').update({
      vestiging, datum, begin, eind, medewerker_id: medewerkerId, notitie, bijgewerkt_op: nu(), ...(anders.moment ? ZONDER_UREN : {}),
    }).eq('user_id', c.userId).eq('id', oud.id).eq('uur_status', oud.uurStatus)
    // Alleen als de dienst nog van dezelfde persoon is: iemand kan hem net opgepakt hebben.
    const { data, error } = await (oud.medewerkerId ? q.eq('medewerker_id', oud.medewerkerId) : q.is('medewerker_id', null)).select('id')
    if (error) return nee(MISLUKT)
    if (!data?.length) return nee(INTUSSEN)
    if (anders.moment) await vervalRuilen(c, [oud.id])
    return ok({ urenTerug: anders.moment && oud.uurStatus === 'doorgegeven' })
  },
  async verwijder(c, b) {
    if (!isId(b.id)) return nee('Onbekende dienst.')
    const oud = await leesDienstRij(c, b.id)
    if (oud === 'fout') return nee(LEESFOUT)
    if (!oud) return nee('Deze dienst bestaat niet meer.')
    const vast = vastTekst(oud)
    if (vast) return nee(vast)
    const { data, error } = await c.admin.from('pa_diensten').delete().eq('user_id', c.userId).eq('id', oud.id).eq('uur_status', oud.uurStatus).select('id')
    if (error) return nee(MISLUKT)
    return data?.length ? ok() : nee(INTUSSEN)
  },
  /** Een open dienst oppakken (trainer) of iemand toewijzen. */
  async neem(c, b) {
    if (!isId(b.id) || !isId(b.medewerkerId)) return nee('Onbekende dienst of medewerker.')
    if (!(await medewerkerBestaat(c, b.medewerkerId))) return nee('Onbekende medewerker.')
    const d = await leesDienstRij(c, b.id)
    if (d === 'fout') return nee(LEESFOUT)
    if (!d || d.medewerkerId) return nee('Iemand anders heeft deze dienst al.')
    if (c.sessie.laag === 'trainer' && isBegonnen(d, new Date())) return nee('Deze dienst is al begonnen. Overleg met je clubmanager.')
    const fout = await bezetFout(c, [{ id: d.id, medewerkerId: b.medewerkerId, datum: d.datum, begin: d.begin, eind: d.eind }])
    if (fout) return nee(fout)
    const { data, error } = await c.admin.from('pa_diensten').update({ medewerker_id: b.medewerkerId, bijgewerkt_op: nu() })
      .eq('user_id', c.userId).eq('id', d.id).is('medewerker_id', null).eq('datum', d.datum).eq('begin', d.begin).eq('eind', d.eind).select('id')
    if (error) return nee(MISLUKT)
    return data?.length ? ok() : nee('Iemand anders heeft deze dienst al.')
  },
  async notitie(c, b) {
    const n = leesNotitie(b)
    if (!n.ok) return n
    const { error } = await c.admin.from('pa_rooster_notities').insert({ user_id: c.userId, ...n.waarde })
    return error ? nee(MISLUKT) : ok()
  },
  async notitieWeg(c, b) {
    if (!isId(b.id)) return nee('Onbekende mededeling.')
    const { data, error } = await c.admin.from('pa_rooster_notities').delete().eq('user_id', c.userId).eq('id', b.id).select('id')
    if (error) return nee(MISLUKT)
    return data?.length ? ok() : nee('Deze mededeling is al weg.')
  },
}
