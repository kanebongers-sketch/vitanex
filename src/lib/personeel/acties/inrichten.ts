// ─── Personeelsapp, wijzigen: inrichten (SERVER-ONLY) ───
// Alleen aanroepen via `voerUit` (../acties.ts): die controleert eerst de rechten.

import { isVestiging } from '../vestigingen'
import { leesVestigingInvoer } from '../inrichten'
import { MISLUKT, nee, nu, ok, type Handler } from './kern'

export const inrichten: Record<string, Handler> = {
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
