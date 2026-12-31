import Link from 'next/link'
import type { Metadata } from 'next'
import { openPagina, type PaginaProps } from '@/lib/personeel/pagina'
import { appPad } from '@/lib/personeel/paden'
import { zichtbarePlekken } from '@/lib/personeel/afscherming'
import { createLifeosAdminClient, lifeosUserId } from '@/lib/lifeos/admin'
import { LAAG_LABEL, ONDERDEEL, zietOnderdeel } from '@/lib/personeel/lagen'
import { PLEK_LABEL, magVerwijderen, type Notitie, type Plek } from '@/lib/personeel/notities'
import { haalNotities } from '@/lib/personeel/notities-opslag'
import { opMoment } from '@/lib/personeel/taken-weergave'
import '@/components/personeel/taken-clubzaken.css'
import { Schil } from '@/components/personeel/Schil'
import { GeenToegang } from '@/components/personeel/GeenToegang'
import { Verversen } from '@/components/personeel/Verversen'
import { FfHero } from '@/components/lifeos/pt-dashboard/FfHero'
import { Foutmelding } from '@/components/lifeos/os/Foutmelding'
import { Notitieboek } from '@/components/personeel/notities/Notitieboek'
import '@/components/personeel/notities/notities.css'

// /testomgeving/<club>/notities: een notitieboek per club (opdracht Kane 29-12-2026,
// "een evernote in elke club") en een voor
// personal training op /testomgeving/pt/notities. Zonder club: alle boeken.
// In een boek een open vel dat zichzelf opslaat (opdracht Kane 31-12-2026).

export const metadata: Metadata = { title: 'Notities' }

/** Regio: alle notitieboeken met hoeveel erin staat en wat het laatst is bijgewerkt. */
function Boeken({ alles, plekken, href }: { alles: readonly Notitie[]; plekken: readonly Plek[]; href: (p: Plek) => string }) {
  return (
    <ul className="pa-kaarten">
      {plekken.map((p) => {
        const hier = alles.filter((n) => n.plek === p)
        const laatste = [...hier].sort((a, b) => b.bijgewerktOp.localeCompare(a.bijgewerktOp))[0]
        return (
          <li key={p}>
            <Link href={href(p)} className="pa-kaart">
              <strong>{PLEK_LABEL[p]}</strong>
              <span>{hier.length === 0 ? 'Nog geen notities' : `${hier.length} ${hier.length === 1 ? 'notitie' : 'notities'}`}</span>
              {laatste ? <small>Laatst: {laatste.titel}, {opMoment(laatste.bijgewerktOp)}</small> : null}
            </Link>
          </li>
        )
      })}
    </ul>
  )
}

export default async function TestNotities(props: PaginaProps) {
  const { toegang, laag, sessie, club } = await openPagina(props, 'notities')
  if (!zietOnderdeel(laag, 'notities')) return <GeenToegang toegang={toegang} onderdeel="notities" club={club} />
  // Elke club heeft een eigen boek: in een club haalt de database alleen dat boek op
  // (een personal trainer wisselt met het boek van PT).
  const mag = zichtbarePlekken(sessie)
  const plekken = club !== null && laag === 'regio' ? [club] : mag
  const alles = await haalNotities(createLifeosAdminClient(), lifeosUserId(), plekken)
  if (!alles) return <Schil toegang={toegang} actief="notities" club={club}><Foutmelding bericht="De notities konden niet geladen worden. Vernieuw de pagina." /></Schil>

  if (club === null) {
    return (
      <Schil toegang={toegang} actief="notities" club={null}>
        <FfHero beeld="binnen" klein boventitel={`Personeelsapp · ${LAAG_LABEL[laag]}`} titel="Notities">
          <p className="ff-hero-sub">{ONDERDEEL.notities.perLaag[laag]}</p>
        </FfHero>
        <Verversen />
        <Boeken alles={alles} plekken={plekken} href={(p) => appPad('notities', p)} />
      </Schil>
    )
  }

  const plek = club
  return (
    <Schil toegang={toegang} actief="notities" club={club}>
      <FfHero beeld="binnen" klein boventitel={`Personeelsapp · ${LAAG_LABEL[laag]}`} titel={`Notities ${PLEK_LABEL[plek]}`} />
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
