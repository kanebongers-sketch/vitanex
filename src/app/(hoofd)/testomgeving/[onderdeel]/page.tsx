import Link from 'next/link'
import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { eisTestToegang } from '@/lib/personeel/toegang'
import { LAGEN, LAAG_LABEL, ONDERDEEL, leesLaag, zietOnderdeel } from '@/lib/personeel/lagen'
import { TestSchil } from '@/components/personeel/TestSchil'
import { GeenToegang } from '@/components/personeel/GeenToegang'
import { FfHero } from '@/components/lifeos/pt-dashboard/FfHero'

// /testomgeving/pt: PT en leads is de PT-app zelf. Alle andere onderdelen
// hebben een eigen pagina (die gaan voor deze dynamische route); de rest is 404.

interface Props {
  params: Promise<{ onderdeel: string }>
  searchParams: Promise<Record<string, string | string[] | undefined>>
}

export async function generateMetadata({ params }: Pick<Props, 'params'>): Promise<Metadata> {
  const { onderdeel } = await params
  return { title: onderdeel === 'pt' ? ONDERDEEL.pt.titel : 'Niet gevonden' }
}

export default async function TestPt({ params, searchParams }: Props) {
  const kane = await eisTestToegang()
  const [{ onderdeel }, zoek] = await Promise.all([params, searchParams])
  if (onderdeel !== 'pt') notFound()
  const laag = leesLaag(zoek.als)
  if (!zietOnderdeel(laag, 'pt')) return <GeenToegang laag={laag} onderdeel="pt" />
  const info = ONDERDEEL.pt

  return (
    <TestSchil laag={laag} actief="pt">
      <FfHero beeld="binnen" klein boventitel={`Personeelsapp · ${LAAG_LABEL[laag]}`} titel={info.titel}>
        <p className="ff-hero-sub">{info.kort}</p>
      </FfHero>
      <section className="pa-leeg" aria-labelledby="pa-pt-kop">
        <h2 id="pa-pt-kop">Wat {LAAG_LABEL[laag].toLowerCase()} hier doet</h2>
        <p>{info.perLaag[laag]}</p>
        <Link className="ptd-knop ptd-knop--primair" href={`/${kane.ptCode}`}>Open de PT-app</Link>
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
