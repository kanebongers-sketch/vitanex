// ─── PT-app: wachtwoord kiezen of vergeten via een maillink (PUUR) ──────────
// Besluit Kane 26-12-2026: "Alleen via mail resetten is voldoende". Geen
// goedkeuring met een controlecode meer: de mail bewijst wie het is.
// Afspraken:
//  1. Het antwoord op een aanvraag is altijd hetzelfde, of er nu een e-mailadres
//     staat of niet (niemand leert zo iets over een account).
//  2. Aanvragen verandert niets: het oude wachtwoord en de toestellen werken tot
//     er met de link een nieuw is gekozen. Een vreemde sluit dus niemand buiten.
//  3. Een link werkt een uur en een keer. Het token staat in de #, zodat het
//     nooit in serverlogs of een verwijzing (referrer) belandt.

export const LINK_GELDIG_MS = 60 * 60_000
/** Per persoon per uur; daarboven stil geen mail meer (zelfde antwoord). */
export const MAX_LINKS_PER_UUR = 3
/** Het stukje na # in de link: /<naam>#nieuw=<token>. */
export const HASH_SLEUTEL = 'nieuw'

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

/** Een geldig e-mailadres in kleine letters, of null. */
export function leesEmail(ruw: unknown): string | null {
  if (typeof ruw !== 'string') return null
  const e = ruw.trim().toLowerCase()
  return e.length <= 254 && EMAIL.test(e) ? e : null
}

/** Het token uit de # van de pagina (`#nieuw=…`), of null. */
export function tokenUitHash(hash: string): string | null {
  const m = /^#?nieuw=([A-Za-z0-9_-]{20,100})$/.exec(hash)
  return m ? m[1] : null
}

export function maillinkUrl(paginaUrl: string, token: string): string {
  return `${paginaUrl}#${HASH_SLEUTEL}=${token}`
}

function escape(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
}

/** De mail: alleen de voornaam en de link, verder niets uit de app. */
export function bouwMaillinkMail(naam: string, url: string, eerste: boolean): { onderwerp: string; tekst: string; html: string } {
  const onderwerp = eerste ? 'Kies je wachtwoord voor de Fit Factory PT-app' : 'Nieuw wachtwoord voor de Fit Factory PT-app'
  const zin = eerste ? 'Met deze link kies je je wachtwoord voor de PT-app.' : 'Je vroeg een nieuw wachtwoord aan voor de PT-app. Met deze link kies je het.'
  const slot = 'De link werkt een uur en een keer. Vroeg je dit niet aan? Dan kun je deze mail negeren: er verandert niets.'
  const tekst = [`Hoi ${naam},`, '', zin, url, '', slot, '', 'Fit Factory Personal Training'].join('\n')
  const html = `<div style="font-family:system-ui,sans-serif;font-size:15px;line-height:1.5;color:#111">
<p>Hoi ${escape(naam)},</p>
<p>${escape(zin)}</p>
<p><a href="${escape(url)}" style="display:inline-block;padding:10px 18px;border-radius:999px;background:#B58E5C;color:#0A0B09;text-decoration:none;font-weight:600">${eerste ? 'Wachtwoord kiezen' : 'Nieuw wachtwoord kiezen'}</a></p>
<p style="color:#555;font-size:13px">${escape(slot)}</p>
<p style="color:#555;font-size:13px">Fit Factory Personal Training</p>
</div>`
  return { onderwerp, tekst, html }
}

/** Melding aan Kane: iemand maakte de eerste keer zelf een account. Zonder wachtwoord, alleen wie en welk adres. */
export function bouwAccountMelding(naam: string, rol: string, email: string, paginaUrl: string, soort: 'account' | 'vergeten' = 'account'): { onderwerp: string; tekst: string; html: string } {
  const onderwerp = soort === 'account' ? `PT-app: ${naam} heeft een account gemaakt` : `PT-app: ${naam} heeft een e-mailadres ingevuld bij wachtwoord vergeten`
  const regels = [
    soort === 'account'
      ? `${naam} (${rol}) heeft op ${paginaUrl} zelf een account gemaakt met het e-mailadres ${email}.`
      : `Bij ${naam} (${rol}) stond nog geen e-mailadres. Bij wachtwoord vergeten op ${paginaUrl} is ${email} ingevuld; de link om een nieuw wachtwoord te kiezen gaat naar dat adres.`,
    'Klopt dit niet? Vraag Claude om dit account terug te zetten: het wachtwoord en e-mailadres gaan dan leeg en alle toestellen worden uitgelogd.',
  ]
  return { onderwerp, tekst: regels.join('\n\n'), html: regels.map((r) => `<p style="font-family:system-ui,sans-serif">${escape(r)}</p>`).join('') }
}

/**
 * De reden die Resend geeft bij een mislukte mail, voor de serverlog: e-mailadressen
 * vervangen door [adres] (geen persoonsgegevens in logs), hooguit 200 tekens.
 */
export function resendReden(fout: { name?: unknown; message?: unknown }): string {
  const naam = typeof fout.name === 'string' ? fout.name : 'onbekend'
  const tekst = typeof fout.message === 'string' ? fout.message.replace(/[^\s<>"'`,;:]+@[^\s<>"'`,;:]+/g, '[adres]').slice(0, 200) : ''
  return tekst ? `${naam}: ${tekst}` : naam
}
