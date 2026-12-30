// ─── Personeelsapp: adressen (PUUR) ─────────────────────────────────────────
// Besluit Kane 29-12-2026: elke club heeft een eigen adres,
// /testomgeving/<club>/<onderdeel>, met het regio-overzicht erboven op
// /testomgeving/<onderdeel>. Alle links komen hier vandaan; bij de livegang
// verandert alleen `BASIS` (dan is het /budel/notities).

import type { Laag, Onderdeel } from './lagen'
import { isPlek, type Plek } from './notities'

export const BASIS = '/testomgeving'

/** Een pagina: een onderdeel, Vandaag (null) of het inrichten. */
export type Pagina = Onderdeel | 'inrichten' | null

/** Beheer gaat over de hele organisatie en heeft geen adres per club. */
export function isPerClub(pagina: Pagina): boolean {
  return pagina !== 'beheer'
}

/** Het adres van een pagina: club null = het regio-overzicht. De regiolaag is de standaard en staat er niet bij. */
export function appPad(pagina: Pagina, laag: Laag, club: Plek | null, vraag: Record<string, string> = {}): string {
  const pad = [BASIS, isPerClub(pagina) ? club : null, pagina].filter(Boolean).join('/')
  const q = new URLSearchParams(vraag)
  if (laag !== 'regio') q.set('als', laag)
  const s = q.toString()
  return s ? `${pad}?${s}` : pad
}

/** Kop bij een schrijfactie: de laag van "Bekijk als" (alleen minder rechten, nooit meer). */
export const LAAG_KOP = 'x-pa-als'

export type Zoek = Record<string, string | string[] | undefined>

const eerste = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v)

/** De club uit een oud adres (?vestiging= of ?plek=), of null. */
export function oudeClub(zoek: Zoek): Plek | null {
  const v = eerste(zoek.vestiging) ?? eerste(zoek.plek)
  return isPlek(v) ? v : null
}

/** De zoekstring zonder club en laag, om mee te nemen bij het doorsturen. */
export function restVraag(zoek: Zoek): Record<string, string> {
  return Object.fromEntries(Object.entries(zoek).flatMap(([k, v]) => {
    const w = eerste(v)
    return w === undefined || k === 'vestiging' || k === 'plek' || k === 'als' ? [] : [[k, w]]
  }))
}
