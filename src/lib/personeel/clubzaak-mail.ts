// ─── Personeelsapp: mail bij een nieuwe clubzaak (SERVER-ONLY) ──────────────
// Naar de adressen van de route van die soort (pa_clubzaak_routes). Afzender
// PT_MAIL_VAN op een in Resend geverifieerd domein; zonder afzender of sleutel
// wordt er niets verstuurd en zegt de app dat eerlijk.

import { Resend } from 'resend'
import { PT_DOMEIN } from '@/lib/fit-factory/domein'
import { meldingMail, type ClubzaakInvoer } from './clubzaken'
import { appPad } from './paden'
import { VESTIGING_LABEL } from './vestigingen'

export type MailStand = 'verstuurd' | 'geen-adres' | 'geen-afzender' | 'mislukt'

export async function mailClubzaak(z: ClubzaakInvoer, door: string, emails: readonly string[]): Promise<MailStand> {
  if (emails.length === 0) return 'geen-adres'
  const van = process.env.PT_MAIL_VAN?.trim()
  const sleutel = process.env.RESEND_API_KEY?.trim()
  if (!van || !sleutel) return 'geen-afzender'
  const link = `https://${PT_DOMEIN}${appPad('clubzaken', z.vestiging, { soort: z.soort })}`
  const mail = meldingMail({ ...z, door }, VESTIGING_LABEL[z.vestiging], link)
  try {
    const { error } = await new Resend(sleutel).emails.send({ from: van, to: [...emails], subject: mail.onderwerp, text: mail.tekst })
    return error ? mislukt(z, error.name) : 'verstuurd'
  } catch (e) {
    return mislukt(z, e instanceof Error ? e.name : 'onbekend')
  }
}

/** In het serverlogboek zonder namen, adressen of inhoud: alleen de soort zaak en de soort fout. */
function mislukt(z: ClubzaakInvoer, fout: string): MailStand {
  console.error(`[personeelsapp] mail bij clubzaak mislukt (${z.soort}): ${fout}`)
  return 'mislukt'
}
