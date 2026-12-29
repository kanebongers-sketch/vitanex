// ─── PT Financials — instellingen en categorieën (SERVER-ONLY) ──────────────

import type { SupabaseClient } from '@supabase/supabase-js'
import type { LeadLink } from '@/lib/lifeos/leads/links'
import { logAudit } from './audit'
import type { WaarschuwingRegels } from './dashboard'
import type { TeltIn } from './resultaat'

export type Uitslag = { ok: true } | { ok: false; fout: string; status: number }
const DB: Uitslag = { ok: false, fout: 'Opslaan is niet gelukt. Probeer het opnieuw.', status: 502 }

export async function slaWaarschuwingenOp(admin: SupabaseClient, link: LeadLink, r: WaarschuwingRegels): Promise<Uitslag> {
  const { error } = await admin.from('pt_fin_instellingen').upsert({ user_id: link.userId, waarschuwingen: r, bijgewerkt_op: new Date().toISOString() }, { onConflict: 'user_id' })
  if (error) return DB
  await logAudit(admin, link, 'instellingen_gewijzigd', 'Waarschuwingen', null, { ...r })
  return { ok: true }
}

const TELT: readonly TeltIn[] = ['operationeel', 'netto', 'uitsluiten']

export function leesCategorie(ruw: unknown): { ok: true; waarde: { naam: string; teltIn: TeltIn; actief: boolean } } | { ok: false; fout: string } {
  if (typeof ruw !== 'object' || ruw === null) return { ok: false, fout: 'Ongeldige invoer.' }
  const o = ruw as Record<string, unknown>
  const naam = typeof o.naam === 'string' ? o.naam.trim() : ''
  if (naam.length < 1 || naam.length > 60) return { ok: false, fout: 'Vul een naam in (tot 60 tekens).' }
  const teltIn = TELT.includes(o.teltIn as TeltIn) ? (o.teltIn as TeltIn) : null
  if (!teltIn) return { ok: false, fout: 'Kies waar deze kosten meetellen.' }
  return { ok: true, waarde: { naam, teltIn, actief: o.actief !== false } }
}

export async function slaCategorieOp(admin: SupabaseClient, link: LeadLink, id: string | null, c: { naam: string; teltIn: TeltIn; actief: boolean }): Promise<Uitslag> {
  const rij = { naam: c.naam, telt_in: c.teltIn, actief: c.actief }
  const { error } = id
    ? await admin.from('pt_fin_categorieen').update(rij).eq('user_id', link.userId).eq('id', id)
    : await admin.from('pt_fin_categorieen').insert({ user_id: link.userId, ...rij })
  if (error) return /unique|duplicate/i.test(error.message) ? { ok: false, fout: 'Er is al een categorie met deze naam.', status: 409 } : DB
  await logAudit(admin, link, 'categorie_gewijzigd', `Categorie ${c.naam}`, id, { ...rij })
  return { ok: true }
}

/** Verwijderen kan alleen als niets de categorie gebruikt; anders deactiveren (de historie blijft kloppen). */
export async function verwijderCategorie(admin: SupabaseClient, link: LeadLink, id: string): Promise<Uitslag> {
  const [f, t] = await Promise.all([
    admin.from('pt_fin_facturen').select('id', { count: 'exact', head: true }).eq('user_id', link.userId).eq('categorie_id', id).neq('status', 'verwijderd'),
    admin.from('pt_fin_terugkerend').select('id', { count: 'exact', head: true }).eq('user_id', link.userId).eq('categorie_id', id),
  ])
  if (f.error || t.error) return DB
  if ((f.count ?? 0) + (t.count ?? 0) > 0) return { ok: false, fout: 'Deze categorie wordt gebruikt. Zet hem op inactief, of geef de facturen eerst een andere categorie.', status: 409 }
  const { data, error } = await admin.from('pt_fin_categorieen').delete().eq('user_id', link.userId).eq('id', id).select('naam')
  if (error) return DB
  if (!data || data.length === 0) return { ok: false, fout: 'Deze categorie bestaat niet.', status: 404 }
  await logAudit(admin, link, 'categorie_gewijzigd', `Categorie ${data[0].naam} verwijderd`, id)
  return { ok: true }
}
