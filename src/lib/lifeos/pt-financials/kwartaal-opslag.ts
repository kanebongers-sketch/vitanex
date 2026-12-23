// ─── PT Financials — kwartaal invoeren (SERVER-ONLY) ────────────────────────
// Uren per PT'er per kwartaal (meteen opgeslagen bij elke wijziging), het
// tarief dat vanaf dat kwartaal geldt, en doorzetten. Alles in het auditlog.

import type { SupabaseClient } from '@supabase/supabase-js'
import type { LeadLink } from '@/lib/lifeos/leads/links'
import { logAudit } from './audit'
import { slaTariefOp } from './beheer-opslag'
import type { Cent } from './geld'
import type { FinMeta } from './opslag'
import { tariefOp } from './personeel'
import { kwartaalLabel, maandenVan } from './uren'

type Uitslag = { ok: true } | { ok: false; fout: string; status: number }
const DB: Uitslag = { ok: false, fout: 'Opslaan is niet gelukt. Probeer het opnieuw.', status: 502 }

export interface UrenInvoer {
  kwartaal: string
  persoonId: string
  vestigingId: string | null
  minutenBinnen: number
  minutenBuiten: number
  /** Uurloon buiten werktijd; null = niet ingevuld. */
  uurloon: Cent | null
  bonusPerUur: Cent
}

export interface UrenRij {
  persoonId: string
  vestigingId: string | null
  minutenBinnen: number
  minutenBuiten: number
  bijgewerktOp: string
  bijgewerktDoor: string
}

function dichteMaand(kwartaal: string, afgesloten: readonly string[]): string | null {
  return maandenVan(kwartaal).find((m) => afgesloten.includes(m)) ?? null
}

export async function haalKwartaal(admin: SupabaseClient, userId: string, kwartaal: string): Promise<{ uren: UrenRij[]; doorgezet: { op: string; door: string } | null } | null> {
  const [u, k] = await Promise.all([
    admin.from('pt_fin_uren').select('persoon_id, vestiging_id, minuten_binnen, minuten_buiten, bijgewerkt_op, bijgewerkt_door').eq('user_id', userId).eq('kwartaal', kwartaal),
    admin.from('pt_fin_kwartalen').select('doorgezet_op, doorgezet_door').eq('user_id', userId).eq('kwartaal', kwartaal).maybeSingle(),
  ])
  if (u.error || k.error) return null
  return {
    uren: (u.data ?? []).map((r) => ({ persoonId: r.persoon_id, vestigingId: r.vestiging_id, minutenBinnen: r.minuten_binnen, minutenBuiten: r.minuten_buiten, bijgewerktOp: r.bijgewerkt_op, bijgewerktDoor: r.bijgewerkt_door })),
    doorgezet: k.data ? { op: k.data.doorgezet_op, door: k.data.doorgezet_door } : null,
  }
}

export async function slaUrenOp(admin: SupabaseClient, link: LeadLink, meta: FinMeta, u: UrenInvoer): Promise<Uitslag> {
  const m = meta.medewerkers.find((x) => x.id === u.persoonId)
  if (!m) return { ok: false, fout: 'Deze PT-medewerker bestaat niet.', status: 404 }
  if (u.vestigingId && !meta.vestigingen.some((v) => v.id === u.vestigingId)) return { ok: false, fout: 'Deze vestiging bestaat niet.', status: 400 }
  const dicht = dichteMaand(u.kwartaal, meta.afgesloten)
  if (dicht) return { ok: false, fout: `${kwartaalLabel(u.kwartaal)} is (deels) afgesloten. Heropen de maand bij Rapportages om de uren te wijzigen.`, status: 409 }

  const { data: oud } = await admin.from('pt_fin_uren').select('vestiging_id, minuten_binnen, minuten_buiten').eq('user_id', link.userId).eq('persoon_id', u.persoonId).eq('kwartaal', u.kwartaal).maybeSingle()
  const { error } = await admin.from('pt_fin_uren').upsert(
    { user_id: link.userId, persoon_id: u.persoonId, kwartaal: u.kwartaal, vestiging_id: u.vestigingId, minuten_binnen: u.minutenBinnen, minuten_buiten: u.minutenBuiten, bijgewerkt_op: new Date().toISOString(), bijgewerkt_door: link.naam },
    { onConflict: 'user_id,persoon_id,kwartaal' },
  )
  if (error) return DB
  const gewijzigd = !oud || oud.vestiging_id !== u.vestigingId || oud.minuten_binnen !== u.minutenBinnen || oud.minuten_buiten !== u.minutenBuiten
  if (gewijzigd) await logAudit(admin, link, 'uren_gewijzigd', `${m.naam}, ${kwartaalLabel(u.kwartaal)}`, u.persoonId, { oud: oud ?? null, nieuw: { vestiging_id: u.vestigingId, minuten_binnen: u.minutenBinnen, minuten_buiten: u.minutenBuiten } })

  // Het tarief vanaf dit kwartaal: alleen bijwerken als het anders is dan wat er toen gold.
  const start = `${maandenVan(u.kwartaal)[0]}-01`
  const t = tariefOp(m.tarieven, start)
  if (!t || t.uurloon !== u.uurloon || t.bonusPerUur !== u.bonusPerUur) {
    const r = await slaTariefOp(admin, link, u.persoonId, { geldigVanaf: start, uurloon: u.uurloon, bonusPerUur: u.bonusPerUur, lastenBp: t?.lastenBp ?? 0, extraPerMaand: t?.extraPerMaand ?? 0 }, meta.afgesloten)
    if (!r.ok) return r
  }
  return { ok: true }
}

export async function zetDoor(admin: SupabaseClient, link: LeadLink, kwartaal: string): Promise<Uitslag> {
  const { error } = await admin.from('pt_fin_kwartalen').upsert({ user_id: link.userId, kwartaal, doorgezet_op: new Date().toISOString(), doorgezet_door: link.naam }, { onConflict: 'user_id,kwartaal' })
  if (error) return DB
  await logAudit(admin, link, 'kwartaal_doorgezet', kwartaalLabel(kwartaal), kwartaal)
  return { ok: true }
}

