// ─── PT-app: antwoord op inloggen of wachtwoord wijzigen (SERVER-ONLY) ───────
// Een plek voor de cookie en de foutteksten, zodat inloggen en wijzigen precies
// hetzelfde zeggen.

import { NextResponse } from 'next/server'
import type { InlogUitkomst } from './links'
import { sessieCookieNaam } from './pin'
import { GEEN_CACHE, foutAntwoord } from './toegang'

const TIJD = new Intl.DateTimeFormat('nl-NL', { hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZone: 'Europe/Amsterdam' })

export function inlogAntwoord(code: string, uit: InlogUitkomst | { staat: 'link_ongeldig' }): NextResponse {
  switch (uit.staat) {
    case 'ok': {
      const res = NextResponse.json({ staat: 'ok' }, { headers: GEEN_CACHE })
      // Path blijft '/': de API leeft op /api/pt/<code>/…, dus een cookie op
      // /<code> zou daar niet meegaan. De naam is per link, dus er botst niets.
      res.cookies.set(sessieCookieNaam(code), uit.token, {
        httpOnly: true,
        secure: process.env.NODE_ENV === 'production',
        sameSite: 'lax',
        path: '/',
        expires: uit.verlooptOp,
      })
      return res
    }
    case 'kies_wachtwoord':
      return NextResponse.json({ staat: 'kies_wachtwoord' }, { headers: GEEN_CACHE })
    case 'fout':
      return foutAntwoord(`Wachtwoord klopt niet. Nog ${uit.over} poging${uit.over === 1 ? '' : 'en'}.`, 401)
    case 'geblokkeerd':
      return foutAntwoord(`Te vaak een fout wachtwoord. Probeer het na ${TIJD.format(new Date(uit.totOp))} opnieuw.`, 429)
    case 'gesloten':
      return foutAntwoord('Te vaak een fout wachtwoord: inloggen is dicht. Kies Wachtwoord vergeten en zet via de mail een nieuw wachtwoord.', 429)
    case 'niet_actief':
      return foutAntwoord('Je hebt nog geen wachtwoord. Vraag hieronder een link aan via je mail.', 403)
    case 'link_ongeldig':
      return foutAntwoord('Deze link werkt niet meer: hij is al gebruikt of ouder dan een uur. Vraag een nieuwe aan.', 410)
    case 'geen_pincode':
      return foutAntwoord('Deze pagina heeft geen wachtwoord. Log in met je hoofdaccount.', 403)
    default:
      return foutAntwoord('Inloggen mislukt. Probeer het opnieuw.', 502)
  }
}
