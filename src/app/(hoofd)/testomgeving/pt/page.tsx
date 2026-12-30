import Link from 'next/link'
import type { Metadata } from 'next'
import { openPagina, type PaginaProps } from '@/lib/personeel/pagina'
import { LAAG_LABEL, ONDERDEEL, zietOnderdeel } from '@/lib/personeel/lagen'
import { Schil } from '@/components/personeel/Schil'
import { GeenToegang } from '@/components/personeel/GeenToegang'
import { FfHero } from '@/components/lifeos/pt-dashboard/FfHero'

// /testomgeving/[club/]pt: PT en leads is de PT-app zelf.

export const metadata: Metadata = { title: ONDERDEEL.pt.titel }

export default async function TestPt(props: PaginaProps) {
  const { toegang, laag, club } = await openPagina(props, 'pt')
  if (!zietOnderdeel(laag, 'pt')) return <GeenToegang toegang={toegang} onderdeel="pt" club={club} />
  const info = ONDERDEEL.pt

  return (
    <Schil toegang={toegang} actief="pt" club={club}>
      <FfHero beeld="binnen" klein boventitel={`Personeelsapp · ${LAAG_LABEL[laag]}`} titel={info.titel}>
        <p className="ff-hero-sub">{info.kort}</p>
      </FfHero>
      <section className="pa-leeg" aria-labelledby="pa-pt-kop">
        <h2 id="pa-pt-kop">Wat je hier doet</h2>
        <p>{info.perLaag[laag]}</p>
        {toegang.ptCode
          ? <Link className="ptd-knop ptd-knop--primair" href={`/${toegang.ptCode}`} prefetch={false}>Open de PT-app</Link>
          : <p className="ptd-hint">Je hebt nog geen PT-app. Dat regelt de regiomanager.</p>}
      </section>
    </Schil>
  )
}
