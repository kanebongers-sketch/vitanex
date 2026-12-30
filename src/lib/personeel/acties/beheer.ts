// ─── Personeelsapp, wijzigen: accounts (SERVER-ONLY) ───
// Alleen aanroepen via `voerUit` (../acties.ts): die controleert eerst de rechten.

import { accountVoor, maakLink, stopAlleSessies, type AccountRij } from '../accounts'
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
  // Een link van iemand die al inlogt laat je alleen aan de regiomanager zien:
  // anders kan een clubmanager zich als een ander voordoen.
  if (a.wachtwoord_hash && c.sessie.laag !== 'regio') return nee('Mailen lukte niet. Vraag de regiomanager om een nieuwe link.')
  return ok({ link: wachtwoordUrl(token) })
}

export const beheer: Record<string, Handler> = {
  async uitnodigen(c, b) {
    if (!isId(b.id)) return nee('Onbekende medewerker.')
    const { data } = await c.admin.from('pa_medewerkers').select('email').eq('user_id', c.userId).eq('id', b.id).eq('actief', true).maybeSingle()
    if (!data) return nee('Onbekende medewerker.')
    if (!(data as { email: string | null }).email) return nee('Vul eerst een e-mailadres in.')
    return nodigUit(c, await accountVoor(c.admin, c.userId, { medewerkerId: b.id }))
  },
  /** Een clubcomputer: inloggen met de naam van de club. */
  async clubcomputer(c, b) {
    if (!isVestiging(b.vestiging)) return nee('Kies een club.')
    return nodigUit(c, await accountVoor(c.admin, c.userId, { vestiging: b.vestiging }))
  },
  /** Overal uitloggen, bijvoorbeeld bij een kwijtgeraakte telefoon. */
  async uitloggen(c, b) {
    const a = isId(b.id) ? await accountVoor(c.admin, c.userId, { medewerkerId: b.id }) : isVestiging(b.vestiging) ? await accountVoor(c.admin, c.userId, { vestiging: b.vestiging }) : null
    if (!a) return nee('Onbekend account.')
    return (await stopAlleSessies(c.admin, a.id)) ? ok() : nee(MISLUKT)
  },
}
