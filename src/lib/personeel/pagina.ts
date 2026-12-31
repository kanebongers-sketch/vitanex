// ─── Personeelsapp: een pagina openen (SERVER-ONLY) ─────────────────────────
// Elke pagina begint hier: wie is het, welke laag, welke club. Dezelfde pagina
// opent het overzicht van alle clubs (regio) of een club; de adressen staan in `paden.ts`.

import { notFound, redirect } from 'next/navigation'
import type { Sessie } from './afscherming'
import { kiesClub } from './club-keuze'
import { staatUit } from './instellingen'
import { haalUit } from './instellingen-opslag'
import type { Laag } from './lagen'
import type { Plek } from './notities'
import { appPad, type Pagina, type Zoek } from './paden'
import { eisToegang, type Toegang } from './toegang'
import { isVestiging, type Vestiging } from './vestigingen'

export interface PaginaProps {
  params: Promise<{ vestiging?: string }>
  searchParams: Promise<Zoek>
}

export interface OpenPagina {
  toegang: Toegang
  sessie: Sessie
  laag: Laag
  /** De club uit het adres, of het notitieboek PT; null = regio-overzicht. */
  club: Plek | null
  /** Dezelfde club als vestiging (het notitieboek PT is geen vestiging). */
  vestiging: Vestiging | null
  zoek: Zoek
}

export async function openPagina({ params, searchParams }: PaginaProps, pagina: Pagina): Promise<OpenPagina> {
  const wie = await eisToegang()
  const [{ vestiging: segment }, zoek, uit] = await Promise.all([params, searchParams, haalUit()])
  const toegang: Toegang = { ...wie, uit }
  const { sessie } = toegang
  const keuze = kiesClub(sessie, pagina, segment, zoek)
  if (keuze.soort === 'weg') notFound()
  if (keuze.soort === 'door') redirect(keuze.naar)
  const vestiging = isVestiging(keuze.club) ? keuze.club : null
  // Uitgezet door de club: terug naar Vandaag, die zegt waarom.
  if (staatUit(uit, vestiging, pagina)) redirect(appPad(null, vestiging, { uit: String(pagina) }))
  return { toegang, sessie, laag: sessie.laag, club: keuze.club, vestiging, zoek }
}
