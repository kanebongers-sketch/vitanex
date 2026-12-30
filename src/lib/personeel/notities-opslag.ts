// ─── Personeelsapp: notities en clubzaken lezen (SERVER-ONLY) ───────────────

import type { SupabaseClient } from '@supabase/supabase-js'
import { alleRijen } from './alle-rijen'
import { isPlek, type Notitie, type Plek } from './notities'
import { isSoort, isStatus, type Clubzaak, type Route, type Soort } from './clubzaken'
import { isVestiging, type Vestiging } from './vestigingen'

type Rij = Record<string, unknown>
const tekstOfNull = (v: unknown) => (typeof v === 'string' && v ? v : null)

/** Notities van de gegeven plekken. Null = lezen mislukt. */
export async function haalNotities(admin: SupabaseClient, userId: string, plekken: readonly Plek[]): Promise<Notitie[] | null> {
  const data = await alleRijen<Rij>((van, tot) => admin.from('pa_notities')
    .select('id, plek, titel, inhoud, vastgezet, bijgewerkt_door, aangemaakt_door, bijgewerkt_op')
    .eq('user_id', userId).in('plek', [...plekken]).order('bijgewerkt_op', { ascending: false }).order('id').range(van, tot))
  return data?.flatMap((r) => (isPlek(r.plek) ? [{
    id: String(r.id), plek: r.plek, titel: String(r.titel), inhoud: String(r.inhoud ?? ''), vastgezet: r.vastgezet === true,
    door: tekstOfNull(r.bijgewerkt_door) ?? tekstOfNull(r.aangemaakt_door), bijgewerktOp: String(r.bijgewerkt_op),
  }] : [])) ?? null
}

/** Clubzaken van een vestiging, of van alle (null), eventueel alleen deze soorten. Null = lezen mislukt. */
export async function haalClubzaken(admin: SupabaseClient, userId: string, vestiging: Vestiging | null, soorten?: readonly Soort[]): Promise<Clubzaak[] | null> {
  if (soorten?.length === 0) return []
  const data = await alleRijen<Rij>((van, tot) => {
    let q = admin.from('pa_clubzaken')
      .select('id, vestiging, soort, titel, omschrijving, bedrag_cent, datum, urgent, status, reactie, door, afgehandeld_door, aangemaakt_op').eq('user_id', userId)
    if (vestiging) q = q.eq('vestiging', vestiging)
    if (soorten) q = q.in('soort', [...soorten])
    return q.order('aangemaakt_op', { ascending: false }).order('id').range(van, tot)
  })
  return data?.flatMap((r) => (isVestiging(r.vestiging) && isSoort(r.soort) && isStatus(r.status) ? [{
    id: String(r.id), vestiging: r.vestiging, soort: r.soort, titel: String(r.titel), omschrijving: String(r.omschrijving ?? ''),
    bedragCent: typeof r.bedrag_cent === 'number' ? r.bedrag_cent : null, datum: tekstOfNull(r.datum), urgent: r.urgent === true,
    status: r.status, reactie: tekstOfNull(r.reactie), door: tekstOfNull(r.door), afgehandeldDoor: tekstOfNull(r.afgehandeld_door),
    aangemaaktOp: String(r.aangemaakt_op),
  }] : [])) ?? null
}

/** De routes per soort clubzaak. Null = lezen mislukt. */
export async function haalRoutes(admin: SupabaseClient, userId: string): Promise<Route[] | null> {
  const { data, error } = await admin.from('pa_clubzaak_routes').select('soort, behandelaars, emails').eq('user_id', userId)
  if (error) return null
  return ((data ?? []) as Rij[]).flatMap((r) => (isSoort(r.soort) ? [{
    soort: r.soort,
    behandelaars: Array.isArray(r.behandelaars) ? r.behandelaars.map(String) : [],
    emails: Array.isArray(r.emails) ? r.emails.map(String) : [],
  }] : []))
}
