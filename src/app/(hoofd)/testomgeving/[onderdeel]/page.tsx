import Link from 'next/link'
import type { Metadata } from 'next'
import { notFound, redirect } from 'next/navigation'
import { CLUB_PAD } from '@/lib/personeel/brug'
import { eisTestToegang } from '@/lib/personeel/toegang'
import { LAGEN, LAAG_LABEL, ONDERDEEL, SMARTCOM_HOOFDSTUKKEN, isOnderdeel, leesLaag, testPad, zietOnderdeel } from '@/lib/personeel/lagen'
import { PT_CLUB, VESTIGINGEN, VESTIGING_LABEL } from '@/lib/personeel/vestigingen'
import { CLUB_LABEL } from '@/lib/lifeos/pt-dashboard/clubs'
import { TestSchil } from '@/components/personeel/TestSchil'
import { FfHero } from '@/components/lifeos/pt-dashboard/FfHero'

interface Props {
  params: Promise<{ onderdeel: string }>
  searchParams: Promise<Record<string, string | string[] | undefined>>
}

export async function generateMetadata({ params }: Pick<Props, 'params'>): Promise<Metadata> {
  const { onderdeel } = await params
  return { title: isOnderdeel(onderdeel) ? ONDERDEEL[onderdeel].titel : 'Niet gevonden' }
}

export default async function TestOnderdeel({ params, searchParams }: Props) {
  const kane = await eisTestToegang()
  const [{ onderdeel }, zoek] = await Promise.all([params, searchParams])
  if (!isOnderdeel(onderdeel)) notFound()
  const laag = leesLaag(zoek.als)
  const info = ONDERDEEL[onderdeel]
  // Het echte scherm: het Fit Factory-gedeelte van AI Your Gym (src/lib/personeel/brug.ts), PT en leads in de PT-app.
  const echt = CLUB_PAD[onderdeel] ?? `/${kane.ptCode}`
  // Als regiomanager meteen naar het echte scherm; de andere lagen zie je eerst hier uitgelegd.
  if (laag === 'regio' && zietOnderdeel(laag, onderdeel)) redirect(echt)

  if (!zietOnderdeel(laag, onderdeel)) {
    return (
      <TestSchil laag={laag} actief={null}>
        <section className="pa-leeg">
          <h1>{info.titel}</h1>
          <p>De laag {LAAG_LABEL[laag].toLowerCase()} ziet dit onderdeel niet. In de echte app is dit een 404.</p>
          <Link className="ptd-knop" href={testPad(null, laag)}>Naar Vandaag</Link>
        </section>
      </TestSchil>
    )
  }

  return (
    <TestSchil laag={laag} actief={onderdeel}>
      <FfHero beeld="binnen" klein boventitel={`Personeelsapp · ${LAAG_LABEL[laag]}`} titel={info.titel}>
        <p className="ff-hero-sub">{info.kort}</p>
      </FfHero>

      <section className="pa-leeg" aria-labelledby="pa-straks-kop">
        <h2 id="pa-straks-kop">Wat {LAAG_LABEL[laag].toLowerCase()} hier doet</h2>
        <p>{info.perLaag[laag]}</p>
        <p className="ptd-meta">Het scherm zelf is het Fit Factory-gedeelte van AI Your Gym. Een eigen inlog per laag komt later; nu open je het als regiomanager.</p>
        <Link className="ptd-knop" href={echt}>Open {info.titel.toLowerCase()}</Link>
      </section>

      {onderdeel === 'smartcom' ? (
        <section className="ptd-sectie" aria-labelledby="pa-hoofdstukken-kop">
          <div className="ptd-sectiekop">
            <h2 id="pa-hoofdstukken-kop">Hoofdstukken</h2>
            <span>leeg tot de eigenaar de protocollen aanlevert</span>
          </div>
          <ul className="pa-kaarten pa-kaarten--klein">
            {SMARTCOM_HOOFDSTUKKEN.map((h) => (
              <li key={h}>
                <div className="pa-kaart">
                  <strong>{h}</strong>
                  <small>0 protocollen</small>
                </div>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {onderdeel === 'vestigingen' ? (
        <section className="ptd-sectie" aria-labelledby="pa-vest-kop">
          <div className="ptd-sectiekop">
            <h2 id="pa-vest-kop">De 8 vestigingen</h2>
            <span>met de club in de PT-app</span>
          </div>
          <ul className="pa-kaarten pa-kaarten--klein">
            {VESTIGINGEN.map((v) => (
              <li key={v}>
                <div className="pa-kaart">
                  <strong>{VESTIGING_LABEL[v]}</strong>
                  <small>PT-app: {CLUB_LABEL[PT_CLUB[v]]}</small>
                </div>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <section className="ptd-sectie" aria-labelledby="pa-lagen-kop">
        <div className="ptd-sectiekop">
          <h2 id="pa-lagen-kop">Per laag</h2>
          <span>wie wat ziet</span>
        </div>
        <ul className="ptd-lijst">
          {LAGEN.map((l) => (
            <li key={l} className="ptd-rij">
              <strong>{LAAG_LABEL[l]}</strong>
              <span className="ptd-meta">{info.perLaag[l] ?? 'Ziet dit onderdeel niet.'}</span>
            </li>
          ))}
        </ul>
      </section>
    </TestSchil>
  )
}
