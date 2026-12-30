// ─── Personeelsapp, wijzigen: taken en poetsrooster (SERVER-ONLY) ───
// Alleen aanroepen via `voerUit` (../acties.ts): die controleert eerst de rechten.

import { isId, leesTaak, type TaakInvoer } from '../invoer'
import { dagenVanWeek, isDatum, maandagVan } from '../tijd'
import { afsluitStand, takenDag, takenVanVandaag } from '../taken'
import { haalAfvinkingen, haalTaken } from '../taken-opslag'
import { isVestiging } from '../vestigingen'
import { namens } from './eigen'
import { MISLUKT, nee, nu, ok, type Antwoord, type Context, type Handler } from './kern'

const TAAK_WEG = 'Deze taak bestaat niet meer. Vernieuw de pagina.'
/** Het grootste gehele getal dat de kolom aankan. */
const MAX_VOLGORDE = 2_147_483_647

const taakRij = (t: TaakInvoer) => ({
  vestiging: t.vestiging, titel: t.titel, uitleg: t.uitleg, soort: t.soort, dagen: t.dagen,
  min_per_week: t.minPerWeek, indien_nodig: t.indienNodig, moment: t.moment,
})

async function nieuw(c: Context, t: TaakInvoer): Promise<Antwoord> {
  const { data: zelfde, error: f1 } = await c.admin.from('pa_taken').select('id').eq('user_id', c.userId).eq('vestiging', t.vestiging)
    .eq('actief', true).eq('titel', t.titel).eq('moment', t.moment).eq('soort', t.soort).limit(1)
  if (f1 || !zelfde) return nee(MISLUKT)
  if (zelfde.length > 0) return nee('Deze taak staat al in de lijst.')
  const { data: laatste, error: f2 } = await c.admin.from('pa_taken').select('volgorde').eq('user_id', c.userId).eq('vestiging', t.vestiging)
    .order('volgorde', { ascending: false }).limit(1)
  if (f2) return nee(MISLUKT)
  const hoogste = Number((laatste?.[0] as { volgorde?: unknown } | undefined)?.volgorde) || 0
  const { error } = await c.admin.from('pa_taken').insert({
    user_id: c.userId, ...taakRij(t), volgorde: Math.min(MAX_VOLGORDE, hoogste + 1), aangemaakt_door: c.door,
  })
  return error ? nee(MISLUKT) : ok()
}

/** Het vinkje dat er al staat; null = geen, undefined = lezen mislukt. */
async function bestaand(c: Context, taakId: string, datum: string): Promise<Record<string, unknown> | null | undefined> {
  const { data, error } = await c.admin.from('pa_taak_afvink').select('door, gedaan_op, medewerker_id')
    .eq('user_id', c.userId).eq('taak_id', taakId).eq('datum', datum).maybeSingle()
  return error ? undefined : (data as Record<string, unknown> | null)
}

const vinkje = (r: Record<string, unknown>, alGedaan: boolean): Antwoord => ok({ door: r.door, gedaanOp: r.gedaan_op, medewerkerId: r.medewerker_id ?? null, alGedaan })

/** Wie het eerst afvinkt staat erbij: een later vinkje overschrijft dat nooit. */
async function vinkAf(c: Context, b: Record<string, unknown>, taakId: string, datum: string): Promise<Antwoord> {
  const al = await bestaand(c, taakId, datum)
  if (al === undefined) return nee(MISLUKT)
  if (al) return vinkje(al, true)
  const wie = await namens(c, b)
  const rij = { taak_id: taakId, datum, user_id: c.userId, medewerker_id: wie.medewerkerId, door: wie.door ?? c.door, gedaan_op: nu() }
  const { error } = await c.admin.from('pa_taak_afvink').insert(rij)
  if (!error) return vinkje(rij, false)
  // Twee keer tegelijk: de ander was net eerder.
  const eerste = error.code === '23505' ? await bestaand(c, taakId, datum) : null
  return eerste ? vinkje(eerste, true) : nee(MISLUKT)
}

export const taken: Record<string, Handler> = {
  async nieuw(c, b) {
    const t = leesTaak(b)
    return t.ok ? nieuw(c, t.waarde) : t
  },
  async wijzig(c, b) {
    if (!isId(b.id)) return nee('Onbekende taak.')
    const t = leesTaak(b)
    if (!t.ok) return t
    const { data, error } = await c.admin.from('pa_taken').update(taakRij(t.waarde)).eq('user_id', c.userId).eq('id', b.id).eq('actief', true).select('id')
    if (error) return nee(MISLUKT)
    return data?.length === 1 ? ok() : nee(TAAK_WEG)
  },
  async weg(c, b) {
    if (!isId(b.id)) return nee('Onbekende taak.')
    // Niet wissen: de afvinkgeschiedenis blijft kloppen.
    const { data, error } = await c.admin.from('pa_taken').update({ actief: false }).eq('user_id', c.userId).eq('id', b.id).select('id')
    if (error) return nee(MISLUKT)
    return data?.length === 1 ? ok() : nee(TAAK_WEG)
  },
  async afvinken(c, b) {
    if (!isId(b.taakId) || !isDatum(b.datum)) return nee('Onbekende taak.')
    if (b.datum > takenDag(new Date())) return nee('Een dag in de toekomst kun je nog niet afvinken.')
    const { data: taak, error } = await c.admin.from('pa_taken').select('id').eq('user_id', c.userId).eq('id', b.taakId).maybeSingle()
    if (error) return nee(MISLUKT)
    if (!taak) return nee(TAAK_WEG)
    if (b.gedaan !== false) return vinkAf(c, b, b.taakId, b.datum)
    // Al weg is ook goed: dan staat er geen vinkje meer, en dat was de vraag.
    const { error: f } = await c.admin.from('pa_taak_afvink').delete().eq('user_id', c.userId).eq('taak_id', b.taakId).eq('datum', b.datum)
    return f ? nee(MISLUKT) : ok()
  },
  /** Een notitie bij de taken van een dag ("koffieautomaat leeg"). */
  async notitie(c, b) {
    if (!isVestiging(b.vestiging) || !isDatum(b.datum)) return nee('Kies een vestiging en dag.')
    const tekst = typeof b.tekst === 'string' ? b.tekst.trim() : ''
    if (!tekst || tekst.length > 500) return nee('Schrijf een notitie van hooguit 500 tekens.')
    const { door } = await namens(c, b)
    const { error } = await c.admin.from('pa_taak_notities').insert({ user_id: c.userId, vestiging: b.vestiging, datum: b.datum, tekst, door: door ?? c.door })
    return error ? nee(MISLUKT) : ok()
  },
  async notitieWeg(c, b) {
    if (!isId(b.id)) return nee('Onbekende notitie.')
    const { data, error } = await c.admin.from('pa_taak_notities').delete().eq('user_id', c.userId).eq('id', b.id).select('id')
    if (error) return nee(MISLUKT)
    return data?.length === 1 ? ok() : nee('Deze notitie bestaat niet meer. Vernieuw de pagina.')
  },
  /** Afsluitronde klaar: wie, hoe laat en hoeveel afsluittaken er nog open stonden (de server telt zelf). */
  async afsluitronde(c, b) {
    if (!isVestiging(b.vestiging)) return nee('Kies een vestiging.')
    const wie = await namens(c, b)
    if (!wie.door) return nee('Kies eerst wie er afsluit.')
    // Na middernacht (tot 04:00) sluit je de avond ervoor af.
    const vandaag = takenDag(new Date())
    const dagen = dagenVanWeek(maandagVan(vandaag))
    const lijst = await haalTaken(c.admin, c.userId, b.vestiging)
    const vinkjes = lijst ? await haalAfvinkingen(c.admin, c.userId, lijst, dagen[0], dagen[6]) : null
    if (!lijst || !vinkjes) return nee(MISLUKT)
    const stand = afsluitStand(takenVanVandaag(lijst, vinkjes, dagen, vandaag))
    const op = nu()
    const { error } = await c.admin.from('pa_afsluitrondes').upsert(
      { user_id: c.userId, vestiging: b.vestiging, datum: vandaag, door: wie.door, medewerker_id: wie.medewerkerId, open_taken: stand.totaal - stand.klaar, op },
      { onConflict: 'user_id,vestiging,datum' },
    )
    return error ? nee(MISLUKT) : ok({ door: wie.door, op, openTaken: stand.totaal - stand.klaar })
  },
}
