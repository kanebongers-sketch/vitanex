// ─── Personeelsapp: mail met een link om een wachtwoord te kiezen (SERVER-ONLY) ─
// Afzender PT_MAIL_VAN op een in Resend geverifieerd domein, plus RESEND_API_KEY.

import { Resend } from 'resend'
import { ptUrl } from '@/lib/fit-factory/domein'
import { maillinkUrl, resendReden } from '@/lib/lifeos/leads/maillink-regels'
import type { LinkSoort } from './inlog-regels'
import { INLOG_PAD } from './paden'

export function mailKlaar(): boolean {
  return Boolean(process.env.PT_MAIL_VAN?.trim() && process.env.RESEND_API_KEY?.trim())
}

/** De link met het token achter de #: zo komt het nooit in serverlogs. */
export function wachtwoordUrl(token: string): string {
  return maillinkUrl(ptUrl(INLOG_PAD), token)
}

export function bouwInlogMail(naam: string, url: string, soort: LinkSoort): { onderwerp: string; tekst: string } {
  const eerste = soort === 'eerste'
  return {
    onderwerp: eerste ? 'Je account voor de Fit Factory personeelsapp' : 'Nieuw wachtwoord voor de Fit Factory personeelsapp',
    tekst: [
      `Hoi ${naam.trim().split(/\s+/)[0]},`, '',
      eerste ? 'Je kunt voortaan je rooster, uren en taken bekijken in de personeelsapp. Kies met deze link je wachtwoord:' : 'Je vroeg een nieuw wachtwoord aan voor de personeelsapp. Kies het met deze link:',
      url, '',
      eerste ? 'De link werkt een week en een keer.' : 'De link werkt een uur en een keer. Vroeg je dit niet aan? Dan kun je deze mail negeren: er verandert niets.', '',
      'Fit Factory',
    ].join('\n'),
  }
}

export async function stuurInlogMail(aan: string, naam: string, token: string, soort: LinkSoort): Promise<boolean> {
  const mail = bouwInlogMail(naam, wachtwoordUrl(token), soort)
  return stuur(aan, mail.onderwerp, mail.tekst)
}

/** Aan het oude adres: het inlogadres is gewijzigd. Zo merkt iemand een wijziging die niet klopt. */
export async function stuurAdresMelding(oudAdres: string, naam: string): Promise<boolean> {
  return stuur(oudAdres, 'Je inlogadres voor de Fit Factory personeelsapp is gewijzigd', [
    `Hoi ${naam.trim().split(/\s+/)[0]},`, '',
    'Je inlogadres voor de personeelsapp is gewijzigd. Met dit adres kun je niet meer inloggen.', '',
    'Wist je hier niet van? Bel dan meteen je clubmanager of de regiomanager.', '',
    'Fit Factory',
  ].join('\n'))
}

async function stuur(aan: string, onderwerp: string, tekst: string): Promise<boolean> {
  const van = process.env.PT_MAIL_VAN?.trim()
  const sleutel = process.env.RESEND_API_KEY?.trim()
  if (!van || !sleutel) return false
  try {
    const { error } = await new Resend(sleutel).emails.send({ from: van, to: aan, subject: onderwerp, text: tekst })
    if (error) console.error('[personeel-inlogmail] versturen mislukt', resendReden(error))
    return !error
  } catch {
    console.error('[personeel-inlogmail] versturen mislukt')
    return false
  }
}
