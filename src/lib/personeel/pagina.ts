// ─── Personeelsapp: een pagina openen (SERVER-ONLY) ─────────────────────────
// Elke pagina begint hier: wie is het, welke laag, welke club. Dezelfde pagina
// staat op /testomgeving/<onderdeel> (regio) en /testomgeving/<club>/<onderdeel>.

import { notFound, redirect } from 'next/navigation'
import type { Sessie } from './afscherming'
import { kiesClub, testSessie } from './club-keuze'
import { leesLaag, type Laag } from './lagen'
import type { Plek } from './notities'
import type { Pagina, Zoek } from './paden'
import { eisTestToegang, type TestToegang } from './toegang'
import { isVestiging, type Vestiging } from './vestigingen'

export interface PaginaProps {
  params: Promise<{ vestiging?: string }>
  searchParams: Promise<Zoek>
}

export interface OpenPagina {
  toegang: TestToegang
  sessie: Sessie
  laag: Laag
  /** De club uit het adres, of het notitieboek PT; null = regio-overzicht. */
  club: Plek | null
  /** Dezelfde club als vestiging (het notitieboek PT is geen vestiging). */
  vestiging: Vestiging | null
  zoek: Zoek
}

export async function openPagina({ params, searchParams }: PaginaProps, pagina: Pagina): Promise<OpenPagina> {
  const toegang = await eisTestToegang()
  const [{ vestiging: segment }, zoek] = await Promise.all([params, searchParams])
  const laag = leesLaag(zoek.als)
  const sessie = testSessie(laag)
  const keuze = kiesClub(sessie, pagina, segment, zoek)
  if (keuze.soort === 'weg') notFound()
  if (keuze.soort === 'door') redirect(keuze.naar)
  return { toegang, sessie, laag, club: keuze.club, vestiging: isVestiging(keuze.club) ? keuze.club : null, zoek }
}
