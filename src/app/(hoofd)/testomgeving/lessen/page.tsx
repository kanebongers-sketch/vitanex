import Link from 'next/link'
import type { Metadata } from 'next'
import { openPagina, type PaginaProps } from '@/lib/personeel/pagina'
import { ONDERDEEL, zietOnderdeel } from '@/lib/personeel/lagen'
import { haalLesroosters } from '@/lib/personeel/lessen-opslag'
import { lesroosterUrl } from '@/lib/personeel/lessen'
import { appPad } from '@/lib/personeel/paden'
import { isoWeekdag, nlDelen } from '@/lib/personeel/tijd'
import { VESTIGINGEN, VESTIGING_LABEL } from '@/lib/personeel/vestigingen'
import { createLifeosAdminClient, lifeosUserId } from '@/lib/lifeos/admin'
import { FfHero } from '@/components/lifeos/pt-dashboard/FfHero'
import { Foutmelding } from '@/components/lifeos/os/Foutmelding'
import { GeenToegang } from '@/components/personeel/GeenToegang'
import { Schil } from '@/components/personeel/Schil'
import { Verversen } from '@/components/personeel/Verversen'
import { LessenBron, LessenVandaag, WeekLessen } from '@/components/personeel/lessen/Lesrooster'

// /testomgeving/[club/]lessen: het groepslesrooster van fitfactory.nl (opdracht
// Kane 31-12-2026), voor iedereen in de club. Zonder club: de clubs om te kiezen.

export const metadata: Metadata = { title: ONDERDEEL.lessen.titel }

export default async function TestLessen(props: PaginaProps) {
  const { toegang, laag, club, vestiging } = await openPagina(props, 'lessen')
  if (!zietOnderdeel(laag, 'lessen')) return <GeenToegang toegang={toegang} onderdeel="lessen" club={club} />
  const { datum: vandaag, tijd: nu } = nlDelen(new Date())
  const dag = isoWeekdag(vandaag)
  const roosters = await haalLesroosters(createLifeosAdminClient(), lifeosUserId(), vestiging ? [vestiging] : VESTIGINGEN)
  const hier = vestiging ? roosters?.[0] : undefined

  return (
    <Schil toegang={toegang} actief="lessen" club={club}>
      <Verversen />
      <FfHero beeld="stretch" klein boventitel={vestiging ? VESTIGING_LABEL[vestiging] : 'Alle vestigingen'} titel={ONDERDEEL.lessen.titel}>
        <p className="ff-hero-sub">{ONDERDEEL.lessen.kort}</p>
      </FfHero>
      {!roosters ? <Foutmelding bericht="Het groepslesrooster kon niet geladen worden. Vernieuw de pagina." /> : null}
      {vestiging && !lesroosterUrl(vestiging) ? <p className="pa-paneel">{VESTIGING_LABEL[vestiging]} heeft nog geen groepslessen.</p> : vestiging && hier ? (
        <>
          <LessenVandaag lessen={hier.lessen} dag={dag} nu={nu} vestiging={vestiging} />
          {hier.lessen.length > 0 ? <WeekLessen lessen={hier.lessen} dag={dag} /> : null}
          <LessenBron rooster={hier} vandaag={vandaag} />
        </>
      ) : null}
      {!vestiging && roosters ? (
        <ul className="pa-vest-kaarten">
          {roosters.map((r) => (
            <li key={r.vestiging}>
              <Link className="pa-vest-kaart" href={appPad('lessen', r.vestiging)}>
                <strong>{VESTIGING_LABEL[r.vestiging]}</strong>
                <small>{!lesroosterUrl(r.vestiging) ? 'Nog geen groepslessen' : r.lessen.length === 0 ? 'Nog niet opgehaald' : `${r.lessen.filter((l) => l.dag === dag).length} vandaag, ${r.lessen.length} per week`}</small>
              </Link>
            </li>
          ))}
        </ul>
      ) : null}
    </Schil>
  )
}
