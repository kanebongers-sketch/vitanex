// ─── Personeelsapp, wijzigen: het rooster (SERVER-ONLY) ───
// Alleen aanroepen via `voerUit` (../acties.ts): die controleert eerst de rechten.

import { isId, leesDienst, leesNotitie } from '../invoer'
import { isDatum } from '../tijd'
import { isVestiging } from '../vestigingen'
import { MISLUKT, medewerkerBestaat, nee, nu, ok, type Handler } from './kern'

export const rooster: Record<string, Handler> = {
  async nieuw(c, b) {
    const d = leesDienst(b)
    if (!d.ok) return d
    if (!(await medewerkerBestaat(c, d.waarde.medewerkerId))) return nee('Onbekende medewerker.')
    const herhaal = Math.min(Math.max(Number(b.weken) || 1, 1), 12)
    const rijen = Array.from({ length: herhaal }, (_, i) => {
      const datum = new Date(`${d.waarde.datum}T12:00:00Z`)
      datum.setUTCDate(datum.getUTCDate() + i * 7)
      return {
        user_id: c.userId, vestiging: d.waarde.vestiging, datum: datum.toISOString().slice(0, 10), begin: d.waarde.begin, eind: d.waarde.eind,
        medewerker_id: d.waarde.medewerkerId, notitie: d.waarde.notitie,
      }
    })
    const { error } = await c.admin.from('pa_diensten').insert(rijen)
    return error ? nee(MISLUKT) : ok({ aantal: rijen.length })
  },
  async wijzig(c, b) {
    if (!isId(b.id)) return nee('Onbekende dienst.')
    const d = leesDienst(b)
    if (!d.ok) return d
    if (!(await medewerkerBestaat(c, d.waarde.medewerkerId))) return nee('Onbekende medewerker.')
    const { error } = await c.admin.from('pa_diensten').update({
      vestiging: d.waarde.vestiging, datum: d.waarde.datum, begin: d.waarde.begin, eind: d.waarde.eind,
      medewerker_id: d.waarde.medewerkerId, notitie: d.waarde.notitie, bijgewerkt_op: nu(),
    }).eq('user_id', c.userId).eq('id', b.id).neq('uur_status', 'verwerkt')
    return error ? nee(MISLUKT) : ok()
  },
  async verwijder(c, b) {
    if (!isId(b.id)) return nee('Onbekende dienst.')
    const { error } = await c.admin.from('pa_diensten').delete().eq('user_id', c.userId).eq('id', b.id).in('uur_status', ['gepland', 'doorgegeven'])
    return error ? nee(MISLUKT) : ok()
  },
  /** Een open dienst oppakken (trainer) of iemand toewijzen. */
  async neem(c, b) {
    if (!isId(b.id) || !isId(b.medewerkerId)) return nee('Onbekende dienst of medewerker.')
    if (!(await medewerkerBestaat(c, b.medewerkerId))) return nee('Onbekende medewerker.')
    const { data, error } = await c.admin.from('pa_diensten').update({ medewerker_id: b.medewerkerId, bijgewerkt_op: nu() })
      .eq('user_id', c.userId).eq('id', b.id).is('medewerker_id', null).select('id')
    if (error) return nee(MISLUKT)
    return data && data.length > 0 ? ok() : nee('Iemand anders heeft deze dienst al.')
  },
  /** Kopieer alle diensten van een week (maandag) naar de week erna, zonder medewerker als `open` waar is. */
  async kopieerWeek(c, b) {
    if (!isDatum(b.maandag) || !isVestiging(b.vestiging)) return nee('Kies een week en vestiging.')
    const tot = new Date(`${b.maandag}T12:00:00Z`)
    tot.setUTCDate(tot.getUTCDate() + 7)
    const { data, error } = await c.admin.from('pa_diensten').select('datum, begin, eind, medewerker_id, notitie')
      .eq('user_id', c.userId).eq('vestiging', b.vestiging).eq('soort', 'werk').gte('datum', b.maandag).lt('datum', tot.toISOString().slice(0, 10))
    if (error) return nee(MISLUKT)
    const bron = (data ?? []) as { datum: string; begin: string; eind: string; medewerker_id: string | null; notitie: string | null }[]
    if (bron.length === 0) return nee('Deze week heeft nog geen diensten om te kopieren.')
    const { count } = await c.admin.from('pa_diensten').select('id', { count: 'exact', head: true })
      .eq('user_id', c.userId).eq('vestiging', b.vestiging).gte('datum', tot.toISOString().slice(0, 10))
      .lt('datum', new Date(tot.getTime() + 7 * 86400000).toISOString().slice(0, 10))
    if ((count ?? 0) > 0) return nee('De volgende week heeft al diensten. Kopieren zou dubbel plannen.')
    const rijen = bron.map((d) => {
      const dag = new Date(`${d.datum}T12:00:00Z`)
      dag.setUTCDate(dag.getUTCDate() + 7)
      return { user_id: c.userId, vestiging: b.vestiging, datum: dag.toISOString().slice(0, 10), begin: d.begin, eind: d.eind, medewerker_id: d.medewerker_id, notitie: d.notitie }
    })
    const { error: e2 } = await c.admin.from('pa_diensten').insert(rijen)
    return e2 ? nee(MISLUKT) : ok({ aantal: rijen.length })
  },
  async notitie(c, b) {
    const n = leesNotitie(b)
    if (!n.ok) return n
    const { error } = await c.admin.from('pa_rooster_notities').insert({ user_id: c.userId, ...n.waarde })
    return error ? nee(MISLUKT) : ok()
  },
  async notitieWeg(c, b) {
    if (!isId(b.id)) return nee('Onbekende mededeling.')
    const { error } = await c.admin.from('pa_rooster_notities').delete().eq('user_id', c.userId).eq('id', b.id)
    return error ? nee(MISLUKT) : ok()
  },
  /** Ruilen: de dienst aanbieden (iedereen van de vestiging mag hem overnemen). */
  async ruilAanbieden(c, b) {
    if (!isId(b.dienstId) || !isId(b.medewerkerId)) return nee('Onbekende dienst.')
    const { data: d } = await c.admin.from('pa_diensten').select('id').eq('user_id', c.userId).eq('id', b.dienstId).eq('medewerker_id', b.medewerkerId).maybeSingle()
    if (!d) return nee('Dit is niet jouw dienst.')
    const opm = typeof b.opmerking === 'string' ? b.opmerking.trim().slice(0, 300) || null : null
    await c.admin.from('pa_ruilverzoeken').update({ status: 'ingetrokken', bijgewerkt_op: nu() }).eq('user_id', c.userId).eq('dienst_id', b.dienstId).in('status', ['open', 'overgenomen'])
    const { error } = await c.admin.from('pa_ruilverzoeken').insert({ user_id: c.userId, dienst_id: b.dienstId, van_medewerker: b.medewerkerId, opmerking: opm })
    return error ? nee(MISLUKT) : ok()
  },
  async ruilOvernemen(c, b) {
    if (!isId(b.id) || !isId(b.medewerkerId)) return nee('Onbekend verzoek.')
    const { data, error } = await c.admin.from('pa_ruilverzoeken').update({ naar_medewerker: b.medewerkerId, status: 'overgenomen', bijgewerkt_op: nu() })
      .eq('user_id', c.userId).eq('id', b.id).eq('status', 'open').neq('van_medewerker', b.medewerkerId).select('id')
    if (error) return nee(MISLUKT)
    return data && data.length > 0 ? ok() : nee('Deze ruil is al door iemand anders opgepakt.')
  },
  /** Clubmanager of regio keurt de ruil goed: de dienst gaat naar de nieuwe medewerker. */
  async ruilBeslis(c, b) {
    if (!isId(b.id)) return nee('Onbekend verzoek.')
    const { data } = await c.admin.from('pa_ruilverzoeken').select('dienst_id, naar_medewerker, status').eq('user_id', c.userId).eq('id', b.id).maybeSingle()
    const r = data as { dienst_id: string; naar_medewerker: string | null; status: string } | null
    if (!r) return nee('Onbekend verzoek.')
    if (b.goed !== true) {
      const { error } = await c.admin.from('pa_ruilverzoeken').update({ status: 'afgewezen', bijgewerkt_op: nu() }).eq('user_id', c.userId).eq('id', b.id)
      return error ? nee(MISLUKT) : ok()
    }
    if (r.status !== 'overgenomen' || !r.naar_medewerker) return nee('Nog niemand heeft deze dienst overgenomen.')
    const { error } = await c.admin.from('pa_diensten').update({ medewerker_id: r.naar_medewerker, bijgewerkt_op: nu() }).eq('user_id', c.userId).eq('id', r.dienst_id)
    if (error) return nee(MISLUKT)
    await c.admin.from('pa_ruilverzoeken').update({ status: 'goedgekeurd', bijgewerkt_op: nu() }).eq('user_id', c.userId).eq('id', b.id)
    return ok()
  },
}
