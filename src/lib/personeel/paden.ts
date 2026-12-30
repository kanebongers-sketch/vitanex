// ─── Personeelsapp: adressen (PUUR) ─────────────────────────────────────────
// Besluit Kane 29-12-2026: elke club heeft een eigen adres. Alle links komen
// hier vandaan. Een schakelaar zet de app live (NEXT_PUBLIC_PERSONEEL_LIVE=1,
// bij de build): medewerkers kunnen dan inloggen en het adres wordt kort.
//   test   /testomgeving/budel/notities   /testomgeving/notities
//   live   /budel/notities                /personeel/notities
// De mappen blijven in src/app/(hoofd)/testomgeving; `src/proxy.ts` vertaalt.

import type { Onderdeel } from './lagen'
import { isPlek, type Plek } from './notities'
import { isVestiging } from './vestigingen'

export const LIVE = process.env.NEXT_PUBLIC_PERSONEEL_LIVE === '1'

const MAP = '/testomgeving'
const ZONDER_CLUB = '/personeel'
export const INLOG_PAD = `${ZONDER_CLUB}/inloggen`

/** Een pagina: een onderdeel, Vandaag (null) of het inrichten. */
export type Pagina = Onderdeel | 'inrichten' | null

/** Beheer gaat over de hele organisatie en heeft geen adres per club. */
export function isPerClub(pagina: Pagina): boolean {
  return pagina !== 'beheer'
}

/** Het adres van een pagina: club null = het overzicht van alle clubs. */
export function appPad(pagina: Pagina, club: Plek | null, vraag: Record<string, string> = {}, live = LIVE): string {
  const plek = isPerClub(pagina) ? club : null
  const begin = !live ? [MAP, plek] : isVestiging(plek) ? [`/${plek}`] : [ZONDER_CLUB, plek]
  const pad = [...begin, pagina].filter(Boolean).join('/')
  const s = new URLSearchParams(vraag).toString()
  return s ? `${pad}?${s}` : pad
}

/** Wat de proxy doet met een adres van de personeelsapp; null = niet van ons. */
export function vertaalPad(pad: string, live = LIVE): { soort: 'herschrijven' | 'omleiden'; pad: string } | null {
  if (!live) return null
  const [, eerste, ...rest] = pad.split('/')
  const staart = rest.filter(Boolean).map((d) => `/${d}`).join('')
  if (isVestiging(eerste)) return { soort: 'herschrijven', pad: `${MAP}/${eerste}${staart}` }
  if (`/${eerste}` === ZONDER_CLUB) return staart === '/inloggen' ? null : { soort: 'herschrijven', pad: `${MAP}${staart}` }
  if (`/${eerste}` === MAP) return { soort: 'omleiden', pad: isVestiging(rest[0]) ? staart : `${ZONDER_CLUB}${staart}` }
  return null
}

export type Zoek = Record<string, string | string[] | undefined>

const eerste = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v)

/** De club uit een oud adres (?vestiging= of ?plek=), of null. */
export function oudeClub(zoek: Zoek): Plek | null {
  const v = eerste(zoek.vestiging) ?? eerste(zoek.plek)
  return isPlek(v) ? v : null
}

/** De zoekstring zonder club, om mee te nemen bij het doorsturen. */
export function restVraag(zoek: Zoek): Record<string, string> {
  return Object.fromEntries(Object.entries(zoek).flatMap(([k, v]) => {
    const w = eerste(v)
    return w === undefined || k === 'vestiging' || k === 'plek' || k === 'als' ? [] : [[k, w]]
  }))
}
