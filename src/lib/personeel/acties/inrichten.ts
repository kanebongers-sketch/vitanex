// ─── Personeelsapp, wijzigen: inrichten (SERVER-ONLY) ───
// Alleen aanroepen via `voerUit` (../acties.ts): die controleert eerst de rechten.

import { createHash } from 'node:crypto'
import { isVestiging, type Vestiging } from '../vestigingen'
import { leesVestigingInvoer } from '../inrichten'
import { MISLUKT, nee, nu, ok, type Context, type Handler } from './kern'

const AL_TAKEN = 'Die vestigingen hebben al taken; kopiëren zou dubbele taken geven.'

type BronTaak = Record<string, unknown> & { id: string }

/** Hoeveel taken een vestiging nu heeft en ooit had. Null = lezen mislukt. */
async function takenStand(c: Context, vestiging: Vestiging): Promise<{ vestiging: Vestiging; actief: number; ooit: number } | null> {
  const tel = () => c.admin.from('pa_taken').select('id', { count: 'exact', head: true }).eq('user_id', c.userId).eq('vestiging', vestiging)
  const [actief, ooit] = await Promise.all([tel().eq('actief', true), tel()])
  if (actief.error || ooit.error || actief.count === null || ooit.count === null) return null
  return { vestiging, actief: actief.count, ooit: ooit.count }
}

/**
 * Een vast id per kopie: wie twee keer tegelijk kopieert maakt twee keer
 * dezelfde rijen en de database weigert de tweede. `ooit` maakt een nieuwe
 * kopie mogelijk nadat alle taken van een vestiging zijn verwijderd.
 */
function kopieId(bron: string, naar: Vestiging, ooit: number): string {
  const h = createHash('sha256').update(`${bron}|${naar}|${ooit}`).digest('hex')
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-8${h.slice(13, 16)}-8${h.slice(17, 20)}-${h.slice(20, 32)}`
}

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
  /** De actieve taken van een vestiging kopiëren naar andere vestigingen zonder taken. */
  async takenKopieren(c, b) {
    if (!isVestiging(b.van)) return nee('Kies de vestiging om van te kopiëren.')
    const naar = Array.isArray(b.naar) ? [...new Set(b.naar.filter(isVestiging))].filter((v) => v !== b.van) : []
    if (naar.length === 0) return nee('Kies minstens een vestiging om naar te kopiëren.')
    const { data: bron, error: f } = await c.admin.from('pa_taken').select('id, titel, uitleg, soort, dagen, min_per_week, indien_nodig, moment, volgorde, teller')
      .eq('user_id', c.userId).eq('vestiging', b.van).eq('actief', true).order('volgorde').order('id')
    if (f) return nee(MISLUKT)
    if (!bron || bron.length === 0) return nee('Deze vestiging heeft nog geen taken.')
    const standen = await Promise.all(naar.map((v) => takenStand(c, v)))
    if (standen.some((s) => s === null)) return nee(MISLUKT)
    const doel = standen.flatMap((s) => (s && s.actief === 0 ? [s] : []))
    if (doel.length === 0) return nee(AL_TAKEN)
    const rijen = doel.flatMap((d) => (bron as unknown as BronTaak[]).map((t) => ({
      ...t, id: kopieId(t.id, d.vestiging, d.ooit), user_id: c.userId, vestiging: d.vestiging, aangemaakt_door: c.door,
    })))
    const { error } = await c.admin.from('pa_taken').insert(rijen)
    if (error) return nee(error.code === '23505' ? AL_TAKEN : MISLUKT)
    return ok({ vestigingen: doel.length, overgeslagen: naar.length - doel.length, taken: bron.length })
  },
}
