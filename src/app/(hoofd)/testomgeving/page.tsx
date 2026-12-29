import Link from 'next/link'
import type { Metadata } from 'next'
import { eisTestToegang } from '@/lib/personeel/toegang'
import { LAAG_LABEL, LAAG_UITLEG, ONDERDEEL, SMARTCOM_HOOFDSTUKKEN, leesLaag, onderdelenVan, testPad } from '@/lib/personeel/lagen'
import { VESTIGINGEN, VESTIGING_LABEL, isPremium } from '@/lib/personeel/vestigingen'
import { TestSchil } from '@/components/personeel/TestSchil'
import { FfHero } from '@/components/lifeos/pt-dashboard/FfHero'
import { Tegel } from '@/components/lifeos/pt-dashboard/Tegel'

export const metadata: Metadata = { title: 'Vandaag' }

interface Props {
  searchParams: Promise<Record<string, string | string[] | undefined>>
}

export default async function TestVandaag({ searchParams }: Props) {
  await eisTestToegang()
  const laag = leesLaag((await searchParams).als)
  const onderdelen = onderdelenVan(laag)

  return (
    <TestSchil laag={laag} actief={null}>
      <FfHero beeld="team" boventitel={`Personeelsapp · ${LAAG_LABEL[laag]}`} titel="Vandaag">
        <p className="ff-hero-sub">{LAAG_UITLEG[laag]}</p>
      </FfHero>

      <div className="ptd-tegels">
        <Tegel getal={String(VESTIGINGEN.length)} label="Vestigingen" uitleg="Eindhoven als Boschdijk en Tongelre" />
        <Tegel getal={String(onderdelen.length)} label="Onderdelen" uitleg={`voor ${LAAG_LABEL[laag].toLowerCase()}`} accent />
        <Tegel getal="0" label="Protocollen" uitleg={`${SMARTCOM_HOOFDSTUKKEN.length} hoofdstukken klaar, inhoud volgt`} />
        <Tegel getal="4" label="Lagen" uitleg="regio, clubmanager, trainer, clubcomputer" />
      </div>

      <section className="ptd-sectie" aria-labelledby="pa-onderdelen-kop">
        <div className="ptd-sectiekop">
          <h2 id="pa-onderdelen-kop">Onderdelen</h2>
          <span>wat {LAAG_LABEL[laag].toLowerCase()} straks kan</span>
        </div>
        <ul className="pa-kaarten">
          {onderdelen.map((o) => (
            <li key={o}>
              <Link href={testPad(o, laag)} className="pa-kaart">
                <strong>{ONDERDEEL[o].titel}</strong>
                <span>{ONDERDEEL[o].perLaag[laag]}</span>
                <small>{ONDERDEEL[o].bron}</small>
              </Link>
            </li>
          ))}
        </ul>
      </section>

      {laag === 'regio' ? (
        <section className="ptd-sectie" aria-labelledby="pa-vest-kop">
          <div className="ptd-sectiekop">
            <h2 id="pa-vest-kop">Vestigingen</h2>
            <span>zeven basic, Eersel premium</span>
          </div>
          <ul className="pa-kaarten pa-kaarten--klein">
            {VESTIGINGEN.map((v) => (
              <li key={v}>
                <Link href={`/testomgeving/taken?vestiging=${v}&weergave=overzicht`} className="pa-kaart">
                  <strong>{VESTIGING_LABEL[v]}</strong>
                  <small>{isPremium(v) ? 'Premium, met horeca' : 'Basic'} · taken en poetsrooster</small>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </TestSchil>
  )
}
