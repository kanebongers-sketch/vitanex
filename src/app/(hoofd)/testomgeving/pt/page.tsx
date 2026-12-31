import Link from 'next/link'
import type { Metadata } from 'next'
import { openPagina, type PaginaProps } from '@/lib/personeel/pagina'
import { LAAG_LABEL, ONDERDEEL, zietOnderdeel } from '@/lib/personeel/lagen'
import { Schil } from '@/components/personeel/Schil'
import { GeenToegang } from '@/components/personeel/GeenToegang'
import { FfHero } from '@/components/lifeos/pt-dashboard/FfHero'
import { Foutmelding } from '@/components/lifeos/os/Foutmelding'
import { Trajecten } from '@/components/personeel/pt/Trajecten'
import { createLifeosAdminClient, lifeosUserId } from '@/lib/lifeos/admin'
import { dagSleutelNl } from '@/lib/lifeos/leads/leads'
import { appPad } from '@/lib/personeel/paden'
import { haalTrajecten } from '@/lib/personeel/trajecten-opslag'
import { PT_CLUB, VESTIGING_LABEL } from '@/lib/personeel/vestigingen'
import '@/components/personeel/rooster-uren.css'

// /testomgeving/[club/]pt: PT en leads is de PT-app zelf. Clubmanager en
// regiomanager zien hier ook welke trajecten er op de club lopen (opdracht Kane
// 31-12-2026), zonder bedragen.

export const metadata: Metadata = { title: ONDERDEEL.pt.titel }

export default async function TestPt(props: PaginaProps) {
  const { toegang, sessie, laag, club, vestiging } = await openPagina(props, 'pt')
  if (!zietOnderdeel(laag, 'pt', sessie.pt)) return <GeenToegang toegang={toegang} onderdeel="pt" club={club} />
  const info = ONDERDEEL.pt
  const leiding = laag === 'regio' || laag === 'clubmanager'
  const trajecten = leiding ? await haalTrajecten(createLifeosAdminClient(), lifeosUserId(), vestiging ? PT_CLUB[vestiging] : null) : []

  return (
    <Schil toegang={toegang} actief="pt" club={club}>
      <FfHero beeld="binnen" klein boventitel={`Personeelsapp · ${LAAG_LABEL[laag]}`} titel={leiding && vestiging ? `PT ${VESTIGING_LABEL[vestiging]}` : info.titel}>
        <p className="ff-hero-sub">{info.kort}</p>
      </FfHero>
      {!leiding ? null : trajecten
        ? <Trajecten trajecten={trajecten} vestiging={vestiging} vandaag={dagSleutelNl(new Date())} naarClub={(v) => appPad('pt', v)} />
        : <Foutmelding bericht="De trajecten konden niet geladen worden. Vernieuw de pagina." />}
      <section className="pa-leeg" aria-labelledby="pa-pt-kop">
        <h2 id="pa-pt-kop">{leiding ? 'De PT-app' : 'Wat je hier doet'}</h2>
        <p>{info.perLaag[laag]}</p>
        {toegang.ptCode
          ? <Link className="ptd-knop ptd-knop--primair" href={`/${toegang.ptCode}`} prefetch={false}>Open de PT-app</Link>
          : <p className="ptd-hint">Je hebt nog geen PT-app. Dat regelt de regiomanager.</p>}
      </section>
    </Schil>
  )
}
