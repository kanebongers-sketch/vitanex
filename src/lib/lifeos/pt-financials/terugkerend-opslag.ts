// ─── PT Financials — terugkerende kosten (SERVER-ONLY) ──────────────────────
// Een post staat een keer in de database en telt per maand of per jaar mee
// (zie kosten.ts). Een maand met een gekoppelde goedgekeurde factuur telt de
// factuur, niet de post: nooit dubbel. Een post die een afgesloten maand raakt
// kan niet met terugwerkende kracht veranderen; zet hem dan stop (eind) en
// maak een nieuwe.

import type { SupabaseClient } from '@supabase/supabase-js'
import type { LeadLink } from '@/lib/lifeos/leads/links'
import { logAudit } from './audit'
import type { Cent } from './geld'
import type { KostenSoort } from './resultaat'
import { raaktAfgesloten, slotMelding } from './slot'

type Kern = Pick<TerugkerendInvoer, 'excl' | 'btw' | 'start' | 'eind' | 'actief' | 'soort' | 'vestigingId' | 'categorieId' | 'frequentie'>

/** In welke maand de post meetelt (alleen de maand, op de start en eind). */
function teltIn(p: Kern, maand: string): boolean {
  return p.actief && maand >= p.start.slice(0, 7) && (!p.eind || maand <= p.eind.slice(0, 7))
}

/**
 * Raakt deze wijziging een afgesloten maand? Geeft die maand, of null.
 * Een afgesloten maand moet na de wijziging precies hetzelfde meetellen.
 */
export function slotVanWijziging(oud: Kern, nieuw: Kern, afgesloten: readonly string[]): string | null {
  const kernGelijk = oud.excl === nieuw.excl && oud.btw === nieuw.btw && oud.soort === nieuw.soort && oud.vestigingId === nieuw.vestigingId && oud.categorieId === nieuw.categorieId && oud.frequentie === nieuw.frequentie
  for (const m of [...afgesloten].sort()) {
    const voor = teltIn(oud, m)
    const na = teltIn(nieuw, m)
    if (voor !== na || (voor && (!kernGelijk || oud.start.slice(5, 7) !== nieuw.start.slice(5, 7)))) return m
  }
  return null
}

export interface TerugkerendInvoer {
  omschrijving: string
  leverancier: string | null
  excl: Cent
  btw: Cent
  btwAftrekbaar: boolean
  categorieId: string | null
  soort: KostenSoort
  vestigingId: string | null
  frequentie: 'maand' | 'jaar'
  start: string
  eind: string | null
  actief: boolean
}

export interface TerugkerendRij extends TerugkerendInvoer {
  id: string
}

const DATUM = /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export function leesTerugkerend(ruw: unknown): { ok: true; waarde: TerugkerendInvoer } | { ok: false; fout: string } {
  if (typeof ruw !== 'object' || ruw === null) return { ok: false, fout: 'Ongeldige invoer.' }
  const o = ruw as Record<string, unknown>
  const omschrijving = typeof o.omschrijving === 'string' ? o.omschrijving.trim().slice(0, 200) : ''
  if (!omschrijving) return { ok: false, fout: 'Vul een omschrijving in.' }
  const excl = typeof o.excl === 'number' && Number.isInteger(o.excl) && o.excl >= 0 ? o.excl : null
  const btw = typeof o.btw === 'number' && Number.isInteger(o.btw) && o.btw >= 0 ? o.btw : null
  if (excl === null || btw === null) return { ok: false, fout: 'Vul het bedrag exclusief btw en het btw-bedrag in.' }
  const soort: KostenSoort | null = o.soort === 'algemeen' || o.soort === 'vestiging' || o.soort === 'personeel' ? o.soort : null
  if (!soort) return { ok: false, fout: 'Kies het soort kosten.' }
  const vestigingId = typeof o.vestigingId === 'string' && UUID.test(o.vestigingId) ? o.vestigingId : null
  if (soort === 'vestiging' && !vestigingId) return { ok: false, fout: 'Kies de vestiging.' }
  const frequentie = o.frequentie === 'maand' || o.frequentie === 'jaar' ? o.frequentie : null
  if (!frequentie) return { ok: false, fout: 'Kies per maand of per jaar.' }
  const start = typeof o.start === 'string' && DATUM.test(o.start) ? o.start : null
  if (!start) return { ok: false, fout: 'Vul de startdatum in.' }
  const eind = typeof o.eind === 'string' && DATUM.test(o.eind) ? o.eind : null
  if (eind && eind < start) return { ok: false, fout: 'De einddatum ligt voor de start.' }
  return {
    ok: true,
    waarde: {
      omschrijving, leverancier: typeof o.leverancier === 'string' && o.leverancier.trim() ? o.leverancier.trim().slice(0, 120) : null,
      excl, btw, btwAftrekbaar: o.btwAftrekbaar !== false, categorieId: typeof o.categorieId === 'string' && UUID.test(o.categorieId) ? o.categorieId : null,
      soort, vestigingId: soort === 'vestiging' ? vestigingId : null, frequentie, start, eind, actief: o.actief !== false,
    },
  }
}

export async function haalTerugkerend(admin: SupabaseClient, userId: string): Promise<TerugkerendRij[] | null> {
  const { data, error } = await admin.from('pt_fin_terugkerend').select('id, omschrijving, leverancier, excl, btw, btw_aftrekbaar, categorie_id, soort, vestiging_id, frequentie, start, eind, actief').eq('user_id', userId).order('start', { ascending: false })
  if (error) return null
  return (data ?? []).map((r) => ({
    id: r.id, omschrijving: r.omschrijving, leverancier: r.leverancier, excl: Number(r.excl), btw: Number(r.btw), btwAftrekbaar: r.btw_aftrekbaar,
    categorieId: r.categorie_id, soort: r.soort, vestigingId: r.vestiging_id, frequentie: r.frequentie, start: r.start, eind: r.eind, actief: r.actief,
  }))
}

type Uitslag = { ok: true; id: string } | { ok: false; fout: string; status: number }
const DB: Uitslag = { ok: false, fout: 'Opslaan is niet gelukt. Probeer het opnieuw.', status: 502 }

const naarDb = (t: TerugkerendInvoer) => ({
  omschrijving: t.omschrijving, leverancier: t.leverancier, excl: t.excl, btw: t.btw, btw_aftrekbaar: t.btwAftrekbaar, categorie_id: t.categorieId,
  soort: t.soort, vestiging_id: t.vestigingId, frequentie: t.frequentie, start: t.start, eind: t.eind, actief: t.actief,
})

/**
 * Opslaan. Een bestaande post die al in een afgesloten maand meetelde mag
 * alleen een einddatum (na die maand) of inactief krijgen; bedrag, start en
 * soort blijven dan staan.
 */
export async function slaTerugkerendOp(admin: SupabaseClient, link: LeadLink, id: string | null, t: TerugkerendInvoer, afgesloten: readonly string[]): Promise<Uitslag> {
  if (!id) {
    const geraakt = raaktAfgesloten(t.start, afgesloten)
    if (geraakt) return { ok: false, fout: slotMelding(geraakt), status: 409 }
    const { data, error } = await admin.from('pt_fin_terugkerend').insert({ user_id: link.userId, ...naarDb(t) }).select('id').single()
    if (error || !data) return DB
    await logAudit(admin, link, 'terugkerend_gewijzigd', `Terugkerend: ${t.omschrijving}`, data.id, { nieuw: naarDb(t) })
    return { ok: true, id: data.id }
  }
  const oud = await admin.from('pt_fin_terugkerend').select('excl, btw, start, soort, vestiging_id, categorie_id, frequentie, eind, actief').eq('user_id', link.userId).eq('id', id).maybeSingle()
  if (oud.error) return DB
  if (!oud.data) return { ok: false, fout: 'Deze post bestaat niet.', status: 404 }
  const o = oud.data
  const slot = slotVanWijziging(
    { excl: Number(o.excl), btw: Number(o.btw), start: o.start, eind: o.eind, actief: o.actief, soort: o.soort, vestigingId: o.vestiging_id, categorieId: o.categorie_id, frequentie: o.frequentie },
    t,
    afgesloten,
  )
  if (slot) return { ok: false, fout: `Deze post telde al mee in ${slot.slice(5)}-${slot.slice(0, 4)}, en die maand is afgesloten. Geef hem een einddatum na die maand en maak zo nodig een nieuwe post.`, status: 409 }
  const { error } = await admin.from('pt_fin_terugkerend').update(naarDb(t)).eq('user_id', link.userId).eq('id', id)
  if (error) return DB
  await logAudit(admin, link, 'terugkerend_gewijzigd', `Terugkerend: ${t.omschrijving}`, id, { voor: o, na: naarDb(t) })
  return { ok: true, id }
}
