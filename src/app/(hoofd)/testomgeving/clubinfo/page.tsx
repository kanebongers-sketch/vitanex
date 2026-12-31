import Link from 'next/link'
import type { Metadata } from 'next'
import { openPagina, type PaginaProps } from '@/lib/personeel/pagina'
import { ONDERDEEL, zietOnderdeel } from '@/lib/personeel/lagen'
import { appPad } from '@/lib/personeel/paden'
import { nlDelen } from '@/lib/personeel/tijd'
import { VESTIGINGEN, VESTIGING_LABEL } from '@/lib/personeel/vestigingen'
import { haalWebinfo } from '@/lib/personeel/webinfo-opslag'
import { createLifeosAdminClient, lifeosUserId } from '@/lib/lifeos/admin'
import { FfHero } from '@/components/lifeos/pt-dashboard/FfHero'
import { Foutmelding } from '@/components/lifeos/os/Foutmelding'
import { GeenToegang } from '@/components/personeel/GeenToegang'
import { Schil } from '@/components/personeel/Schil'
import { Abonnementen, ClubGegevens, UitlegLijst, Voorzieningen, WebBron } from '@/components/personeel/clubinfo/Clubinfo'

// /testomgeving/[club/]clubinfo: wat fitfactory.nl over de club vertelt (opdracht
// Kane 31-12-2026), voor iedereen in de club. Zonder club: de clubs om te kiezen.

export const metadata: Metadata = { title: ONDERDEEL.clubinfo.titel }

export default async function TestClubinfo(props: PaginaProps) {
  const { toegang, laag, club, vestiging } = await openPagina(props, 'clubinfo')
  if (!zietOnderdeel(laag, 'clubinfo')) return <GeenToegang toegang={toegang} onderdeel="clubinfo" club={club} />
  const { datum: vandaag } = nlDelen(new Date())
  const [admin, uid] = [createLifeosAdminClient(), lifeosUserId()]
  const [hier, vragen] = await Promise.all([vestiging ? haalWebinfo(admin, uid, vestiging) : null, haalWebinfo(admin, uid, 'vragen')])
  const info = hier?.inhoud

  return (
    <Schil toegang={toegang} actief="clubinfo" club={club}>
      <FfHero beeld="binnen" klein boventitel={vestiging ? VESTIGING_LABEL[vestiging] : 'Alle vestigingen'} titel={ONDERDEEL.clubinfo.titel}>
        <p className="ff-hero-sub">{ONDERDEEL.clubinfo.kort}</p>
      </FfHero>
      {vestiging && info ? (
        <>
          <ClubGegevens info={info} />
          <Abonnementen info={info} />
          <Voorzieningen info={info} />
        </>
      ) : vestiging ? <Foutmelding bericht="De informatie van de website is nog niet opgehaald. Probeer het over een paar minuten opnieuw." /> : (
        <ul className="pa-vest-kaarten">
          {VESTIGINGEN.map((v) => <li key={v}><Link className="pa-vest-kaart" href={appPad('clubinfo', v)}><strong>{VESTIGING_LABEL[v]}</strong><small>Tijden, abonnementen en voorzieningen</small></Link></li>)}
        </ul>
      )}
      <UitlegLijst id="pa-info-vragen" titel="Veelgestelde vragen" kort="van leden, tik om het antwoord te zien" lijst={vragen?.inhoud ?? []} />
      <WebBron sleutel={vestiging ?? 'vragen'} op={(vestiging ? hier : vragen)?.opgehaaldOp ?? null} vandaag={vandaag} />
    </Schil>
  )
}
