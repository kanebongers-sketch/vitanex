// ─── PT Financials — beheer: tarieven, vestigingen, werktijden (SERVER-ONLY) ─
// Elke wijziging komt in het auditlog, met de oude en de nieuwe waarde.

import type { SupabaseClient } from '@supabase/supabase-js'
import type { LeadLink } from '@/lib/lifeos/leads/links'
import { logAudit } from './audit'
import type { Tarief } from './personeel'
import { raaktAfgesloten, slotMelding } from './slot'
import type { Blok } from './werktijden'

export type BeheerUitslag = { ok: true } | { ok: false; fout: string; status: number }
const DB: BeheerUitslag = { ok: false, fout: 'Opslaan is niet gelukt. Probeer het opnieuw.', status: 502 }

export async function slaTariefOp(admin: SupabaseClient, link: LeadLink, persoonId: string, t: Tarief, afgesloten: readonly string[]): Promise<BeheerUitslag> {
  const dicht = raaktAfgesloten(t.geldigVanaf, afgesloten)
  if (dicht) return { ok: false, fout: `Dit tarief zou terugwerken in een afgesloten maand. ${slotMelding(dicht)}`, status: 409 }
  const { data: oud } = await admin.from('pt_fin_tarieven').select('uurloon, bonus_per_uur, lasten_bp, extra_per_maand').eq('user_id', link.userId).eq('persoon_id', persoonId).eq('geldig_vanaf', t.geldigVanaf).maybeSingle()
  const { error } = await admin.from('pt_fin_tarieven').upsert(
    { user_id: link.userId, persoon_id: persoonId, geldig_vanaf: t.geldigVanaf, uurloon: t.uurloon, bonus_per_uur: t.bonusPerUur, lasten_bp: t.lastenBp, extra_per_maand: t.extraPerMaand, aangemaakt_door: link.naam },
    { onConflict: 'persoon_id,geldig_vanaf' },
  )
  if (error) return DB
  await logAudit(admin, link, 'tarief_gewijzigd', 'Tarief PT-medewerker', persoonId, { geldig_vanaf: t.geldigVanaf, oud: oud ?? null, nieuw: { uurloon: t.uurloon, bonus_per_uur: t.bonusPerUur, lasten_bp: t.lastenBp, extra_per_maand: t.extraPerMaand } })
  return { ok: true }
}

export async function verwijderTarief(admin: SupabaseClient, link: LeadLink, persoonId: string, geldigVanaf: string, afgesloten: readonly string[]): Promise<BeheerUitslag> {
  const dicht = raaktAfgesloten(geldigVanaf, afgesloten)
  if (dicht) return { ok: false, fout: slotMelding(dicht), status: 409 }
  const { data, error } = await admin.from('pt_fin_tarieven').delete().eq('user_id', link.userId).eq('persoon_id', persoonId).eq('geldig_vanaf', geldigVanaf).select('uurloon, bonus_per_uur, lasten_bp, extra_per_maand')
  if (error) return DB
  if (!data || data.length === 0) return { ok: false, fout: 'Dit tarief bestaat niet.', status: 404 }
  await logAudit(admin, link, 'tarief_gewijzigd', 'Tarief verwijderd', persoonId, { geldig_vanaf: geldigVanaf, oud: data[0] })
  return { ok: true }
}

export async function zetMedewerkerVestigingen(admin: SupabaseClient, link: LeadLink, persoonId: string, vestigingIds: readonly string[]): Promise<BeheerUitslag> {
  const { error: weg } = await admin.from('pt_fin_medewerker_vestigingen').delete().eq('user_id', link.userId).eq('persoon_id', persoonId)
  if (weg) return DB
  if (vestigingIds.length > 0) {
    const { error } = await admin.from('pt_fin_medewerker_vestigingen').insert(vestigingIds.map((v) => ({ user_id: link.userId, persoon_id: persoonId, vestiging_id: v })))
    if (error) return DB
  }
  await logAudit(admin, link, 'medewerker_gewijzigd', 'Vestigingen van PT-medewerker', persoonId, { vestigingen: vestigingIds })
  return { ok: true }
}

export interface VestigingInvoer {
  naam: string
  actief: boolean
  vasteKostenMaand: number
  sportivityNamen: string[]
}

export function leesVestigingInvoer(ruw: unknown): { ok: true; waarde: VestigingInvoer } | { ok: false; fout: string } {
  if (typeof ruw !== 'object' || ruw === null) return { ok: false, fout: 'Ongeldige invoer.' }
  const o = ruw as Record<string, unknown>
  const naam = typeof o.naam === 'string' ? o.naam.trim() : ''
  if (naam.length < 1 || naam.length > 80) return { ok: false, fout: 'Vul een naam in (tot 80 tekens).' }
  const kosten = Number(o.vasteKostenMaand ?? 0)
  if (!Number.isInteger(kosten) || kosten < 0 || kosten > 100_000_000) return { ok: false, fout: 'Vaste kosten per maand: vul een geldig bedrag in.' }
  const namen = Array.isArray(o.sportivityNamen) ? o.sportivityNamen.filter((x): x is string => typeof x === 'string').map((x) => x.trim().toLowerCase()).filter(Boolean).slice(0, 20) : []
  return { ok: true, waarde: { naam, actief: o.actief !== false, vasteKostenMaand: kosten, sportivityNamen: [...new Set(namen)] } }
}

export async function slaVestigingOp(admin: SupabaseClient, link: LeadLink, id: string | null, v: VestigingInvoer): Promise<BeheerUitslag & { id?: string }> {
  const rij = { naam: v.naam, actief: v.actief, vaste_kosten_maand: v.vasteKostenMaand, sportivity_namen: v.sportivityNamen }
  if (id) {
    const { data: oud } = await admin.from('pt_fin_vestigingen').select('naam, actief, vaste_kosten_maand, sportivity_namen').eq('user_id', link.userId).eq('id', id).maybeSingle()
    if (!oud) return { ok: false, fout: 'Deze vestiging bestaat niet.', status: 404 }
    const { error } = await admin.from('pt_fin_vestigingen').update(rij).eq('user_id', link.userId).eq('id', id)
    if (error) return /unique|duplicate/i.test(error.message) ? { ok: false, fout: 'Er is al een vestiging met deze naam.', status: 409 } : DB
    await logAudit(admin, link, 'vestiging_gewijzigd', `Vestiging ${v.naam}`, id, { oud, nieuw: rij })
    return { ok: true, id }
  }
  const { data, error } = await admin.from('pt_fin_vestigingen').insert({ user_id: link.userId, ...rij }).select('id').single()
  if (error || !data) return error && /unique|duplicate/i.test(error.message) ? { ok: false, fout: 'Er is al een vestiging met deze naam.', status: 409 } : DB
  await logAudit(admin, link, 'vestiging_toegevoegd', `Vestiging ${v.naam}`, data.id, { nieuw: rij })
  return { ok: true, id: data.id }
}

export async function slaWerktijdenOp(admin: SupabaseClient, link: LeadLink, scope: 'standaard' | 'vestiging' | 'medewerker', sleutel: string, blokken: readonly Blok[] | null): Promise<BeheerUitslag> {
  if (blokken === null) {
    if (scope === 'standaard') return { ok: false, fout: 'De standaard werktijden kunnen niet worden verwijderd.', status: 400 }
    const { error } = await admin.from('pt_fin_werktijden').delete().eq('user_id', link.userId).eq('scope', scope).eq('sleutel', sleutel)
    if (error) return DB
  } else {
    const { error } = await admin.from('pt_fin_werktijden').upsert({ user_id: link.userId, scope, sleutel: scope === 'standaard' ? '' : sleutel, blokken, bijgewerkt_op: new Date().toISOString() }, { onConflict: 'user_id,scope,sleutel' })
    if (error) return DB
  }
  await logAudit(admin, link, 'werktijden_gewijzigd', `Werktijden ${scope}`, sleutel || null, { blokken })
  return { ok: true }
}
