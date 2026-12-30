// ─── Personeelsapp, wijzigen: accounts (SERVER-ONLY) ───
// Alleen aanroepen via `voerUit` (../acties.ts): die controleert eerst de rechten.

import { accountVoor, bestaandAccount, maakLink, stopAlleSessies, type AccountRij } from '../accounts'
import { stuurInlogMail, wachtwoordUrl } from '../inlog-mail'
import { isId } from '../invoer'
import { isVestiging } from '../vestigingen'
import { MISLUKT, nee, ok, type Antwoord, type Context, type Handler } from './kern'

/** Een link naar het account sturen, of tonen als mailen niet kan. */
async function nodigUit(c: Context, a: AccountRij | null): Promise<Antwoord> {
  if (!a) return nee(MISLUKT)
  const token = await maakLink(c.admin, a.id, 'eerste', new Date())
  if (!token) return nee(MISLUKT)
  const m = a.medewerker
  if (m?.email && (await stuurInlogMail(m.email, m.naam, token, 'eerste'))) return ok({ gemaild: m.email })
  // Een link van iemand die ooit al inlogde laat je alleen aan de regiomanager zien:
  // anders kan een clubmanager zich als een ander voordoen.
  if ((a.wachtwoord_hash || a.laatst_actief_op) && c.sessie.laag !== 'regio') return nee('Mailen lukte niet. Vraag de regiomanager om een nieuwe link.')
  return ok({ link: wachtwoordUrl(token) })
}

export const beheer: Record<string, Handler> = {
  async uitnodigen(c, b) {
    if (!isId(b.id)) return nee('Onbekende medewerker.')
    const { data } = await c.admin.from('pa_medewerkers').select('email, laag, vestigingen').eq('user_id', c.userId).eq('id', b.id).eq('actief', true).maybeSingle()
    if (!data) return nee('Onbekende medewerker.')
    const m = data as { email: string | null; laag: string; vestigingen: unknown }
    if (!m.email) return nee('Vul eerst een e-mailadres in.')
    // Een PT'er ziet het notitieboek van alle PT'ers: dat account geeft alleen de regiomanager.
    if (m.laag === 'pt' && c.sessie.laag !== 'regio') return nee('Een PT\'er uitnodigen doet de regiomanager.')
    if (m.laag !== 'eigenaar' && !(Array.isArray(m.vestigingen) && m.vestigingen.length > 0)) return nee('Kies eerst in welke club deze medewerker werkt.')
    return nodigUit(c, await accountVoor(c.admin, c.userId, { medewerkerId: b.id }))
  },
  /** Een clubcomputer: inloggen met de naam van de club. */
  async clubcomputer(c, b) {
    if (!isVestiging(b.vestiging)) return nee('Kies een club.')
    return nodigUit(c, await accountVoor(c.admin, c.userId, { vestiging: b.vestiging }))
  },
  /** Overal uitloggen, bijvoorbeeld bij een kwijtgeraakte telefoon. */
  async uitloggen(c, b) {
    const wie = isId(b.id) ? { medewerkerId: b.id } : isVestiging(b.vestiging) ? { vestiging: b.vestiging } : null
    const a = wie ? await bestaandAccount(c.admin, c.userId, wie) : null
    if (a === 'db') return nee(MISLUKT)
    if (!a) return nee('Dit account bestaat nog niet.')
    return (await stopAlleSessies(c.admin, a.id)) ? ok() : nee(MISLUKT)
  },
}
