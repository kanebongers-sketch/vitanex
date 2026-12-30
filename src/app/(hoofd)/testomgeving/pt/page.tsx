import Link from 'next/link'
import type { Metadata } from 'next'
import { openPagina, type PaginaProps } from '@/lib/personeel/pagina'
import { LAGEN, LAAG_LABEL, ONDERDEEL, zietOnderdeel } from '@/lib/personeel/lagen'
import { TestSchil } from '@/components/personeel/TestSchil'
import { GeenToegang } from '@/components/personeel/GeenToegang'
import { FfHero } from '@/components/lifeos/pt-dashboard/FfHero'

// /testomgeving/[club/]pt: PT en leads is de PT-app zelf.

export const metadata: Metadata = { title: ONDERDEEL.pt.titel }

export default async function TestPt(props: PaginaProps) {
  const { toegang, laag, club } = await openPagina(props, 'pt')
  if (!zietOnderdeel(laag, 'pt')) return <GeenToegang laag={laag} onderdeel="pt" club={club} />
  const info = ONDERDEEL.pt

  return (
    <TestSchil laag={laag} actief="pt" club={club}>
      <FfHero beeld="binnen" klein boventitel={`Personeelsapp · ${LAAG_LABEL[laag]}`} titel={info.titel}>
        <p className="ff-hero-sub">{info.kort}</p>
      </FfHero>
      <section className="pa-leeg" aria-labelledby="pa-pt-kop">
        <h2 id="pa-pt-kop">Wat {LAAG_LABEL[laag].toLowerCase()} hier doet</h2>
        <p>{info.perLaag[laag]}</p>
        <Link className="ptd-knop ptd-knop--primair" href={`/${toegang.ptCode}`}>Open de PT-app</Link>
      </section>
      <section className="ptd-sectie" aria-labelledby="pa-lagen-kop">
        <div className="ptd-sectiekop"><h2 id="pa-lagen-kop">Per laag</h2><span>wie wat ziet</span></div>
        <ul className="ptd-lijst">
          {LAGEN.map((l) => (
            <li key={l} className="ptd-rij"><strong>{LAAG_LABEL[l]}</strong><span className="ptd-meta">{info.perLaag[l] ?? 'Ziet dit onderdeel niet.'}</span></li>
          ))}
        </ul>
      </section>
    </TestSchil>
  )
}
