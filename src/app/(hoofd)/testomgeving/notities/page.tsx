import Link from 'next/link'
import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { openPagina, type PaginaProps } from '@/lib/personeel/pagina'
import { appPad } from '@/lib/personeel/paden'
import { zichtbarePlekken } from '@/lib/personeel/afscherming'
import { createLifeosAdminClient, lifeosUserId } from '@/lib/lifeos/admin'
import { zietOnderdeel } from '@/lib/personeel/lagen'
import { PLEK_LABEL, magVerwijderen } from '@/lib/personeel/notities'
import { haalNotities } from '@/lib/personeel/notities-opslag'
import '@/components/personeel/taken-clubzaken.css'
import { Schil } from '@/components/personeel/Schil'
import { GeenToegang } from '@/components/personeel/GeenToegang'
import { Verversen } from '@/components/personeel/Verversen'
import { Foutmelding } from '@/components/lifeos/os/Foutmelding'
import { Notitieboek } from '@/components/personeel/notities/Notitieboek'
import '@/components/personeel/notities/notities.css'

// /testomgeving/<club>/notities: een notitieboek per club (opdracht Kane 29-12-2026,
// "een evernote in elke club") en een voor
// personal training op /testomgeving/pt/notities. Het boek van
// een club ziet alleen de club zelf, niet de regio (besluit Kane 31-12-2026).
// In een boek een open vel dat zichzelf opslaat (opdracht Kane 31-12-2026).

export const metadata: Metadata = { title: 'Notities' }

export default async function TestNotities(props: PaginaProps) {
  const { toegang, laag, sessie, club } = await openPagina(props, 'notities')
  if (!zietOnderdeel(laag, 'notities')) return <GeenToegang toegang={toegang} onderdeel="notities" club={club} />
  // Zonder club stuurt `openPagina` altijd door naar een boek.
  if (club === null) notFound()
  // Elke club heeft een eigen boek: in een club haalt de database alleen dat boek op
  // (een personal trainer wisselt met het boek van PT).
  const plekken = zichtbarePlekken(sessie)
  const alles = await haalNotities(createLifeosAdminClient(), lifeosUserId(), plekken)
  if (!alles) return <Schil toegang={toegang} actief="notities" club={club}><Foutmelding bericht="De notities konden niet geladen worden. Vernieuw de pagina." /></Schil>

  const plek = club
  return (
    <Schil toegang={toegang} actief="notities" club={club}>
      <Verversen />
      {plekken.length > 1 ? (
        <nav className="ptd-keuzes" aria-label="Notitieboek">
          {plekken.map((p) => (
            <Link key={p} className="ptd-chip" href={appPad('notities', p)} aria-current={p === plek ? 'true' : undefined}>
              {PLEK_LABEL[p]} <small>{alles.filter((n) => n.plek === p).length}</small>
            </Link>
          ))}
        </nav>
      ) : null}
      <Notitieboek key={plek} notities={alles.filter((n) => n.plek === plek)} plek={plek} magWeg={magVerwijderen(laag)} />
    </Schil>
  )
}
