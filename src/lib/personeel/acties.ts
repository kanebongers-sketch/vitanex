// ─── Personeelsapp: alle wijzigingen (SERVER-ONLY) ──────────────────────────
// Een plek voor elke schrijfactie van de personeelsapp (eigen tabellen pa_*,
// migratie 518, los van AI Your Gym). De route /api/personeel/[onderdeel]
// controleert eerst wie het is, `poort.ts` wat die mag; hier invoer, regels en opslaan. Elke
// query filtert op user_id (de eigenaar, LIFEOS_USER_ID).

import type { SupabaseClient } from '@supabase/supabase-js'
import {
  alsObject, isId, leesAfwezig, leesDienst, leesLead, leesMedewerker, leesNotitie, leesProtocol, leesTaak, leesUren,
  LEAD_STATUSSEN, type Uitkomst,
} from './invoer'
import { dagenVanWeek, isDatum, maandagVan } from '@/lib/personeel/tijd'
import { afsluitStand, takenVanVandaag } from './taken'
import { haalAfvinkingen, haalTaken } from './taken-opslag'
import { SMARTCOM_HOOFDSTUKKEN } from './lagen'
import { isVestiging } from './vestigingen'
import { leesVestigingInvoer } from './inrichten'
import { dagSleutelNl } from '@/lib/lifeos/leads/leads'
import { leesNotitieInvoer } from './notities'
import { isStatus, leesClubzaak, leesRoute } from './clubzaken'
import { mailClubzaak } from './clubzaak-mail'
import type { Sessie } from './afscherming'
import { magActie } from './poort'

export interface Context {
  admin: SupabaseClient
  userId: string
  /** Wie het is en bij welke clubs die hoort; de poort controleert elke actie. */
  sessie: Sessie
  /** Wie de actie doet, voor het logboek. */
  door: string
}

export type Antwoord = Uitkomst<Record<string, unknown>>

const ok = (w: Record<string, unknown> = {}): Antwoord => ({ ok: true, waarde: w })
const nee = (fout: string): Antwoord => ({ ok: false, fout })
const MISLUKT = 'Opslaan is niet gelukt. Probeer het opnieuw.'

type Handler = (c: Context, b: Record<string, unknown>) => Promise<Antwoord>

function nu(): string {
  return new Date().toISOString()
}

/** Bestaat deze medewerker (actief) bij deze eigenaar? */
async function medewerkerBestaat(c: Context, id: string | null): Promise<boolean> {
  if (id === null) return true
  const { data } = await c.admin.from('pa_medewerkers').select('id').eq('user_id', c.userId).eq('id', id).eq('actief', true).maybeSingle()
  return data !== null
}

// ── Rooster ─────────────────────────────────────────────────────────────────

const rooster: Record<string, Handler> = {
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

// ── Uren ────────────────────────────────────────────────────────────────────

const uren: Record<string, Handler> = {
  /** Gewerkte tijd doorgeven voor een dienst (trainer, of de leiding namens hem). */
  async doorgeven(c, b) {
    if (!isId(b.id)) return nee('Onbekende dienst.')
    const u = leesUren(b)
    if (!u.ok) return u
    const { data, error } = await c.admin.from('pa_diensten').update({
      gewerkt_begin: u.waarde.begin, gewerkt_eind: u.waarde.eind, pauze_min: u.waarde.pauzeMin, uren_opmerking: u.waarde.opmerking,
      uur_status: 'doorgegeven', bijgewerkt_op: nu(),
    }).eq('user_id', c.userId).eq('id', b.id).not('medewerker_id', 'is', null).in('uur_status', ['gepland', 'doorgegeven']).select('id')
    if (error) return nee(MISLUKT)
    return data && data.length > 0 ? ok() : nee('Deze uren zijn al goedgekeurd.')
  },
  async goedkeuren(c, b) {
    const ids = Array.isArray(b.ids) ? b.ids.filter(isId).slice(0, 500) : []
    if (ids.length === 0) return nee('Kies de uren die je goedkeurt.')
    const { data, error } = await c.admin.from('pa_diensten').update({ uur_status: 'goedgekeurd', goedgekeurd_door: c.door, goedgekeurd_op: nu(), bijgewerkt_op: nu() })
      .eq('user_id', c.userId).in('id', ids).eq('uur_status', 'doorgegeven').select('id')
    return error ? nee(MISLUKT) : ok({ aantal: data?.length ?? 0 })
  },
  async terug(c, b) {
    if (!isId(b.id)) return nee('Onbekende dienst.')
    const { error } = await c.admin.from('pa_diensten').update({ uur_status: 'doorgegeven', goedgekeurd_door: null, goedgekeurd_op: null, bijgewerkt_op: nu() })
      .eq('user_id', c.userId).eq('id', b.id).eq('uur_status', 'goedgekeurd')
    return error ? nee(MISLUKT) : ok()
  },
  async verwerkt(c, b) {
    const ids = Array.isArray(b.ids) ? b.ids.filter(isId).slice(0, 2000) : []
    if (ids.length === 0) return nee('Geen goedgekeurde uren gekozen.')
    const { data, error } = await c.admin.from('pa_diensten').update({ uur_status: 'verwerkt', bijgewerkt_op: nu() })
      .eq('user_id', c.userId).in('id', ids).eq('uur_status', 'goedgekeurd').select('id')
    return error ? nee(MISLUKT) : ok({ aantal: data?.length ?? 0 })
  },
}

// ── Ziek en verlof ──────────────────────────────────────────────────────────

const afwezig: Record<string, Handler> = {
  async melden(c, b) {
    const a = leesAfwezig(b)
    if (!a.ok) return a
    if (!(await medewerkerBestaat(c, a.waarde.medewerkerId))) return nee('Onbekende medewerker.')
    const status = a.waarde.soort === 'ziek' ? 'gemeld' : 'aangevraagd'
    const { error } = await c.admin.from('pa_afwezigheid').insert({
      user_id: c.userId, medewerker_id: a.waarde.medewerkerId, soort: a.waarde.soort, van: a.waarde.van, tot: a.waarde.tot, status, opmerking: a.waarde.opmerking,
    })
    if (error) return nee(MISLUKT)
    // Ziek: de diensten in die periode worden open, zodat de clubmanager ze kan vullen.
    if (a.waarde.soort === 'ziek') await openDiensten(c, a.waarde.medewerkerId, a.waarde.van, a.waarde.tot ?? a.waarde.van)
    return ok()
  },
  async beter(c, b) {
    if (!isId(b.id) || !isDatum(b.datum)) return nee('Kies de dag dat iemand beter is.')
    const { error } = await c.admin.from('pa_afwezigheid').update({ status: 'beter', tot: b.datum, bijgewerkt_op: nu() })
      .eq('user_id', c.userId).eq('id', b.id).eq('soort', 'ziek').eq('status', 'gemeld').lte('van', b.datum)
    return error ? nee(MISLUKT) : ok()
  },
  async beslis(c, b) {
    if (!isId(b.id)) return nee('Onbekende aanvraag.')
    const { data, error } = await c.admin.from('pa_afwezigheid').update({ status: b.goed === true ? 'goedgekeurd' : 'afgewezen', behandeld_door: c.door, bijgewerkt_op: nu() })
      .eq('user_id', c.userId).eq('id', b.id).eq('soort', 'verlof').eq('status', 'aangevraagd').select('medewerker_id, van, tot')
    if (error) return nee(MISLUKT)
    const r = (data ?? [])[0] as { medewerker_id: string; van: string; tot: string } | undefined
    if (r && b.goed === true) await openDiensten(c, r.medewerker_id, r.van, r.tot)
    return ok()
  },
}

/** Diensten van iemand die ziek is of verlof heeft: open zetten (nog niet doorgegeven). */
async function openDiensten(c: Context, medewerkerId: string, van: string, tot: string): Promise<void> {
  await c.admin.from('pa_diensten').update({ medewerker_id: null, bijgewerkt_op: nu() })
    .eq('user_id', c.userId).eq('medewerker_id', medewerkerId).gte('datum', van).lte('datum', tot).eq('uur_status', 'gepland')
}

// ── Team ────────────────────────────────────────────────────────────────────

const team: Record<string, Handler> = {
  async nieuw(c, b) {
    const m = leesMedewerker(b)
    if (!m.ok) return m
    const { error } = await c.admin.from('pa_medewerkers').insert({ user_id: c.userId, ...medewerkerRij(m.waarde) })
    return error ? nee(MISLUKT) : ok()
  },
  async wijzig(c, b) {
    if (!isId(b.id)) return nee('Onbekende medewerker.')
    const m = leesMedewerker(b)
    if (!m.ok) return m
    const { error } = await c.admin.from('pa_medewerkers').update({ ...medewerkerRij(m.waarde), bijgewerkt_op: nu() }).eq('user_id', c.userId).eq('id', b.id)
    return error ? nee(MISLUKT) : ok()
  },
  /** Uit dienst: niet meer in te plannen; geplande diensten vanaf vandaag worden open. */
  async uitDienst(c, b) {
    if (!isId(b.id)) return nee('Onbekende medewerker.')
    const { error } = await c.admin.from('pa_medewerkers').update({ actief: false, bijgewerkt_op: nu() }).eq('user_id', c.userId).eq('id', b.id)
    if (error) return nee(MISLUKT)
    await c.admin.from('pa_diensten').update({ medewerker_id: null, bijgewerkt_op: nu() })
      .eq('user_id', c.userId).eq('medewerker_id', b.id).gte('datum', dagSleutelNl(new Date())).eq('uur_status', 'gepland')
    return ok()
  },
}

function medewerkerRij(m: ReturnType<typeof leesMedewerker> extends Uitkomst<infer T> ? T : never) {
  return { naam: m.naam, email: m.email, telefoon: m.telefoon, laag: m.laag, vestigingen: m.vestigingen, kleur: m.kleur, contracturen: m.contracturen }
}

// ── Taken en poetsrooster ───────────────────────────────────────────────────

const taken: Record<string, Handler> = {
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

// ── Inrichten (de eigen intake) ─────────────────────────────────────────────

const inrichten: Record<string, Handler> = {
  /** Gegevens van een vestiging opslaan; met `bevestigen` telt hij als ingericht. */
  async vestiging(c, b) {
    const v = leesVestigingInvoer(b)
    if (!v.ok) return v
    const w = v.waarde
    const rij: Record<string, unknown> = {
      user_id: c.userId, vestiging: w.vestiging, adres: w.adres, telefoon: w.telefoon, email: w.email,
      openingstijden: w.openingstijden, bemand: w.bemand, bijgewerkt_op: nu(),
    }
    if (w.bevestigen) Object.assign(rij, { gecontroleerd_op: nu(), gecontroleerd_door: c.door })
    const { error } = await c.admin.from('pa_vestigingen').upsert(rij, { onConflict: 'user_id,vestiging' })
    return error ? nee(MISLUKT) : ok()
  },
  /** De actieve taken van een vestiging kopieren naar andere vestigingen zonder taken. */
  async takenKopieren(c, b) {
    if (!isVestiging(b.van)) return nee('Kies de vestiging om van te kopieren.')
    const naar = Array.isArray(b.naar) ? [...new Set(b.naar.filter(isVestiging))].filter((v) => v !== b.van) : []
    if (naar.length === 0) return nee('Kies minstens een vestiging om naar te kopieren.')
    const { data: bron, error: f1 } = await c.admin.from('pa_taken').select('titel, uitleg, soort, dagen, min_per_week, indien_nodig, volgorde')
      .eq('user_id', c.userId).eq('vestiging', b.van).eq('actief', true).order('volgorde')
    if (f1) return nee(MISLUKT)
    if (!bron || bron.length === 0) return nee('Deze vestiging heeft nog geen taken.')
    const { data: bezet, error: f2 } = await c.admin.from('pa_taken').select('vestiging').eq('user_id', c.userId).eq('actief', true).in('vestiging', naar)
    if (f2) return nee(MISLUKT)
    const vol = new Set((bezet ?? []).map((r) => r.vestiging as string))
    const doel = naar.filter((v) => !vol.has(v))
    if (doel.length === 0) return nee('Die vestigingen hebben al taken; kopieren zou dubbele taken geven.')
    const rijen = doel.flatMap((v) => bron.map((t) => ({ ...t, user_id: c.userId, vestiging: v, aangemaakt_door: c.door })))
    const { error } = await c.admin.from('pa_taken').insert(rijen)
    return error ? nee(MISLUKT) : ok({ vestigingen: doel.length, overgeslagen: naar.length - doel.length, taken: bron.length })
  },
}

// ── Smartcom (protocollen) ──────────────────────────────────────────────────

const smartcom: Record<string, Handler> = {
  async nieuw(c, b) {
    const p = leesProtocol(b, SMARTCOM_HOOFDSTUKKEN)
    if (!p.ok) return p
    const { data, error } = await c.admin.from('pa_protocollen').insert({ user_id: c.userId, ...p.waarde, volgorde: Date.now() % 1_000_000_000 }).select('id').single()
    return error ? nee(MISLUKT) : ok({ id: (data as { id: string }).id })
  },
  /** Opslaan; met `nieuweVersie` telt het als wijziging die iedereen opnieuw moet lezen. */
  async wijzig(c, b) {
    if (!isId(b.id)) return nee('Onbekend protocol.')
    const p = leesProtocol(b, SMARTCOM_HOOFDSTUKKEN)
    if (!p.ok) return p
    const { data: oud } = await c.admin.from('pa_protocollen').select('versie').eq('user_id', c.userId).eq('id', b.id).maybeSingle()
    if (!oud) return nee('Onbekend protocol.')
    const versie = (oud as { versie: number }).versie + (b.nieuweVersie === true ? 1 : 0)
    const { error } = await c.admin.from('pa_protocollen').update({ ...p.waarde, versie, bijgewerkt_op: nu() }).eq('user_id', c.userId).eq('id', b.id)
    return error ? nee(MISLUKT) : ok()
  },
  async weg(c, b) {
    if (!isId(b.id)) return nee('Onbekend protocol.')
    const { error } = await c.admin.from('pa_protocollen').delete().eq('user_id', c.userId).eq('id', b.id)
    return error ? nee(MISLUKT) : ok()
  },
  async gelezen(c, b) {
    if (!isId(b.id) || !isId(b.medewerkerId)) return nee('Onbekend protocol.')
    const { data } = await c.admin.from('pa_protocollen').select('versie').eq('user_id', c.userId).eq('id', b.id).eq('gepubliceerd', true).maybeSingle()
    if (!data || !(await medewerkerBestaat(c, b.medewerkerId))) return nee('Onbekend protocol.')
    const { error } = await c.admin.from('pa_protocol_gelezen').upsert({ protocol_id: b.id, medewerker_id: b.medewerkerId, versie: (data as { versie: number }).versie })
    return error ? nee(MISLUKT) : ok()
  },
}

// ── Leads (fitness) ─────────────────────────────────────────────────────────

const leads: Record<string, Handler> = {
  async nieuw(c, b) {
    const l = leesLead(b)
    if (!l.ok) return l
    const v = l.waarde
    const { error } = await c.admin.from('pa_leads').insert({
      user_id: c.userId, vestiging: v.vestiging, naam: v.naam, telefoon: v.telefoon, email: v.email, bron: v.bron, status: v.status,
      opvolgen_op: v.opvolgenOp ?? dagSleutelNl(new Date()), notitie: v.notitie,
    })
    return error ? nee(MISLUKT) : ok()
  },
  async wijzig(c, b) {
    if (!isId(b.id)) return nee('Onbekende lead.')
    const l = leesLead(b)
    if (!l.ok) return l
    const v = l.waarde
    const { error } = await c.admin.from('pa_leads').update({
      vestiging: v.vestiging, naam: v.naam, telefoon: v.telefoon, email: v.email, bron: v.bron, status: v.status, opvolgen_op: v.opvolgenOp, notitie: v.notitie, bijgewerkt_op: nu(),
    }).eq('user_id', c.userId).eq('id', b.id)
    return error ? nee(MISLUKT) : ok()
  },
  /** Contactmoment: een regel in het logboek, eventueel een nieuwe status en opvolgdatum. */
  async contact(c, b) {
    if (!isId(b.id)) return nee('Onbekende lead.')
    const tekst = typeof b.tekst === 'string' ? b.tekst.trim().slice(0, 500) : ''
    if (!tekst) return nee('Schrijf kort wat er besproken is.')
    const wijzig: Record<string, unknown> = { bijgewerkt_op: nu() }
    if ((LEAD_STATUSSEN as readonly string[]).includes(String(b.status))) wijzig.status = b.status
    if (isDatum(b.opvolgenOp)) wijzig.opvolgen_op = b.opvolgenOp
    else if (b.opvolgenOp === null) wijzig.opvolgen_op = null
    const { data, error } = await c.admin.from('pa_leads').update(wijzig).eq('user_id', c.userId).eq('id', b.id).select('id')
    if (error || !data || data.length === 0) return nee(MISLUKT)
    const { error: e2 } = await c.admin.from('pa_lead_log').insert({ user_id: c.userId, lead_id: b.id, tekst, door: c.door })
    return e2 ? nee(MISLUKT) : ok()
  },
  async weg(c, b) {
    if (!isId(b.id)) return nee('Onbekende lead.')
    const { error } = await c.admin.from('pa_leads').delete().eq('user_id', c.userId).eq('id', b.id)
    return error ? nee(MISLUKT) : ok()
  },
}

// ── Notities (een notitieboek per club en voor PT) ──────────────────────────

const notities: Record<string, Handler> = {
  async nieuw(c, b) {
    const n = leesNotitieInvoer(b)
    if (!n.ok) return n
    const { data, error } = await c.admin.from('pa_notities').insert({ user_id: c.userId, ...n.waarde, aangemaakt_door: c.door, bijgewerkt_door: c.door }).select('id').single()
    return error ? nee(MISLUKT) : ok({ id: (data as { id: string }).id })
  },
  async wijzig(c, b) {
    if (!isId(b.id)) return nee('Onbekende notitie.')
    const n = leesNotitieInvoer(b)
    if (!n.ok) return n
    // De club ligt vast: een notitie verhuist nooit naar een andere club.
    const { data, error } = await c.admin.from('pa_notities').update({ titel: n.waarde.titel, inhoud: n.waarde.inhoud, vastgezet: n.waarde.vastgezet, bijgewerkt_door: c.door, bijgewerkt_op: nu() }).eq('user_id', c.userId).eq('id', b.id).select('id')
    return error || !data || data.length === 0 ? nee(MISLUKT) : ok()
  },
  async vastzetten(c, b) {
    if (!isId(b.id)) return nee('Onbekende notitie.')
    const { error } = await c.admin.from('pa_notities').update({ vastgezet: b.vastgezet === true }).eq('user_id', c.userId).eq('id', b.id)
    return error ? nee(MISLUKT) : ok()
  },
  async weg(c, b) {
    if (!isId(b.id)) return nee('Onbekende notitie.')
    const { error } = await c.admin.from('pa_notities').delete().eq('user_id', c.userId).eq('id', b.id)
    return error ? nee(MISLUKT) : ok()
  },
}

// ── Clubzaken (facilitair, inkoop, declaraties, klachten) ──────────────────

const clubzaken: Record<string, Handler> = {
  async nieuw(c, b) {
    const z = leesClubzaak(b)
    if (!z.ok) return z
    const v = z.waarde
    const { error } = await c.admin.from('pa_clubzaken').insert({
      user_id: c.userId, vestiging: v.vestiging, soort: v.soort, titel: v.titel, omschrijving: v.omschrijving,
      bedrag_cent: v.bedragCent, datum: v.datum, urgent: v.urgent, door: c.door,
    })
    if (error) return nee(MISLUKT)
    const { data: route } = await c.admin.from('pa_clubzaak_routes').select('emails').eq('user_id', c.userId).eq('soort', v.soort).maybeSingle()
    const emails = Array.isArray((route as { emails?: unknown } | null)?.emails) ? (route as { emails: string[] }).emails : []
    return ok({ mail: await mailClubzaak(v, c.door, emails) })
  },
  /** Regiomanager: wie deze soort afhandelt en welke adressen een mail krijgen. */
  async route(c, b) {
    const r = leesRoute(b)
    if (!r.ok) return r
    const ids = r.waarde.behandelaars
    if (ids.length > 0) {
      const { data } = await c.admin.from('pa_medewerkers').select('id').eq('user_id', c.userId).eq('actief', true).in('id', ids)
      if ((data ?? []).length !== ids.length) return nee('Onbekende medewerker.')
    }
    const { error } = await c.admin.from('pa_clubzaak_routes').upsert({
      user_id: c.userId, soort: r.waarde.soort, behandelaars: ids, emails: r.waarde.emails, bijgewerkt_door: c.door, bijgewerkt_op: nu(),
    })
    return error ? nee(MISLUKT) : ok()
  },
  /** Regiomanager: status zetten, met een korte reactie voor de clubmanager. */
  async status(c, b) {
    if (!isId(b.id) || !isStatus(b.status)) return nee('Onbekende zaak.')
    const reactie = typeof b.reactie === 'string' && b.reactie.trim() ? b.reactie.trim().slice(0, 1000) : null
    const klaar = b.status === 'klaar' || b.status === 'afgewezen'
    const { data, error } = await c.admin.from('pa_clubzaken').update({
      status: b.status, ...(reactie !== null ? { reactie } : {}), afgehandeld_door: klaar ? c.door : null, bijgewerkt_op: nu(),
    }).eq('user_id', c.userId).eq('id', b.id).select('id')
    return error || !data || data.length === 0 ? nee(MISLUKT) : ok()
  },
  async weg(c, b) {
    if (!isId(b.id)) return nee('Onbekende zaak.')
    const { error } = await c.admin.from('pa_clubzaken').delete().eq('user_id', c.userId).eq('id', b.id).eq('status', 'open')
    return error ? nee(MISLUKT) : ok()
  },
}

export const ACTIES: Record<string, Record<string, Handler>> = { rooster, uren, afwezig, team, taken, smartcom, leads, inrichten, notities, clubzaken }

/** Voer een actie uit; onbekend onderdeel of onbekende actie = null (de route geeft dan een 404). */
export async function voerUit(c: Context, onderdeel: string, body: unknown): Promise<Antwoord | null> {
  const b = alsObject(body)
  const groep = Object.hasOwn(ACTIES, onderdeel) ? ACTIES[onderdeel] : undefined
  const naam = typeof b?.actie === 'string' ? b.actie : ''
  const handler = groep && Object.hasOwn(groep, naam) ? groep[naam] : undefined
  if (!b || !handler) return null
  // Niet toegestaan ziet er hetzelfde uit als niet bestaand.
  if (!(await magActie(c, onderdeel, naam, b))) return null
  return handler(c, b)
}
