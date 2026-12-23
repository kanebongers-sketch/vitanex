// ─── PT Financials — loon per PT'er (SERVER-ONLY) ───────────────────────────
// Bij Instellingen staat per PT'er een doorberekend loon per uur (wat het de
// werkgever kost, alles erin) en de bonus per uur. Dat tarief geldt voor alle
// open maanden: afgesloten maanden houden hun momentopname en blijven op slot.

import type { SupabaseClient } from '@supabase/supabase-js'
import type { LeadLink } from '@/lib/lifeos/leads/links'
import { logAudit } from './audit'
import type { Cent } from './geld'
import type { FinMeta } from './opslag'

type Uitslag = { ok: true } | { ok: false; fout: string; status: number }

/** De eerste dag na de laatste afgesloten maand; zonder afgesloten maanden geldt het altijd. */
export function loonGeldtVanaf(afgesloten: readonly string[]): string {
  const laatste = [...afgesloten].sort().pop()
  if (!laatste) return '2000-01-01'
  const [j, m] = laatste.split('-').map(Number)
  return m === 12 ? `${j + 1}-01-01` : `${j}-${String(m + 1).padStart(2, '0')}-01`
}

export async function zetLoon(admin: SupabaseClient, link: LeadLink, meta: FinMeta, persoonId: string, uurloon: Cent | null, bonusPerUur: Cent): Promise<Uitslag> {
  const m = meta.medewerkers.find((x) => x.id === persoonId)
  if (!m) return { ok: false, fout: 'Deze PT-medewerker bestaat niet.', status: 404 }
  const vanaf = loonGeldtVanaf(meta.afgesloten)
  const oud = [...m.tarieven].filter((t) => t.geldigVanaf <= vanaf).pop() ?? null
  if (oud && oud.uurloon === uurloon && oud.bonusPerUur === bonusPerUur && oud.lastenBp === 0 && !m.tarieven.some((t) => t.geldigVanaf > vanaf)) return { ok: true }

  const { error } = await admin.from('pt_fin_tarieven').upsert(
    { user_id: link.userId, persoon_id: persoonId, geldig_vanaf: vanaf, uurloon, bonus_per_uur: bonusPerUur, lasten_bp: 0, extra_per_maand: oud?.extraPerMaand ?? 0, aangemaakt_door: link.naam },
    { onConflict: 'persoon_id,geldig_vanaf' },
  )
  if (error) return { ok: false, fout: 'Opslaan is niet gelukt. Probeer het opnieuw.', status: 502 }
  // Latere tarieven zouden dit loon overschrijven: een loon per PT'er, dus weg ermee.
  const { error: weg } = await admin.from('pt_fin_tarieven').delete().eq('user_id', link.userId).eq('persoon_id', persoonId).gt('geldig_vanaf', vanaf)
  if (weg) return { ok: false, fout: 'Opslaan is niet gelukt. Probeer het opnieuw.', status: 502 }
  await logAudit(admin, link, 'tarief_gewijzigd', `Loon ${m.naam}`, persoonId, {
    geldig_vanaf: vanaf,
    oud: oud ? { uurloon: oud.uurloon, bonus_per_uur: oud.bonusPerUur, lasten_bp: oud.lastenBp } : null,
    nieuw: { uurloon, bonus_per_uur: bonusPerUur, lasten_bp: 0 },
  })
  return { ok: true }
}
