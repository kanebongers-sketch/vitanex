// ─── Personeelsapp, wijzigen: instellingen per club (SERVER-ONLY) ───
// Alleen aanroepen via `voerUit` (../acties.ts): die controleert eerst de rechten.

import { isId } from '../invoer'
import { isSchakelbaar, leesUit, schakel } from '../instellingen'
import { isTeller } from '../taken'
import { isVestiging } from '../vestigingen'
import { MISLUKT, nee, nu, ok, type Handler } from './kern'

/** Zoveel taken tegelijk; een lijst van een club is veel korter. */
const MAX_TAKEN = 100

export const instellingen: Record<string, Handler> = {
  /** Een onderdeel aan of uit voor een club. */
  async onderdeel(c, b) {
    if (!isVestiging(b.vestiging)) return nee('Kies een vestiging.')
    if (!isSchakelbaar(b.onderdeel) || typeof b.aan !== 'boolean') return nee('Dit onderdeel kun je niet aan of uit zetten.')
    const { data, error: leesfout } = await c.admin.from('pa_vestigingen').select('vestiging, onderdelen_uit').eq('user_id', c.userId).eq('vestiging', b.vestiging).maybeSingle()
    if (leesfout) return nee(MISLUKT)
    const uit = schakel((data ? leesUit([data])[b.vestiging] : null) ?? [], b.onderdeel, b.aan)
    const { error } = await c.admin.from('pa_vestigingen')
      .upsert({ user_id: c.userId, vestiging: b.vestiging, onderdelen_uit: uit, bijgewerkt_op: nu() }, { onConflict: 'user_id,vestiging' })
    return error ? nee(MISLUKT) : ok()
  },
  /** Bij welke teller deze taken horen: dagelijkse taken of poetstaken. */
  async teller(c, b) {
    if (!isVestiging(b.vestiging)) return nee('Kies een vestiging.')
    const ids = Array.isArray(b.ids) ? [...new Set(b.ids)].filter(isId) : []
    if (!isTeller(b.teller) || ids.length === 0 || ids.length > MAX_TAKEN) return nee('Kies een taak en een teller.')
    const { error } = await c.admin.from('pa_taken').update({ teller: b.teller }).eq('user_id', c.userId).eq('vestiging', b.vestiging).in('id', ids)
    return error ? nee(MISLUKT) : ok()
  },
}
