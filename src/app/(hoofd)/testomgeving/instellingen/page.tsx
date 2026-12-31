import Link from 'next/link'
import type { Metadata } from 'next'
import { openPagina, type PaginaProps } from '@/lib/personeel/pagina'
import { appPad } from '@/lib/personeel/paden'
import { createLifeosAdminClient, lifeosUserId } from '@/lib/lifeos/admin'
import { staatUit } from '@/lib/personeel/instellingen'
import { haalTaken } from '@/lib/personeel/taken-opslag'
import { ONDERDEEL, zietOnderdeel } from '@/lib/personeel/lagen'
import { VESTIGINGEN, VESTIGING_LABEL } from '@/lib/personeel/vestigingen'
import '@/components/personeel/taken-clubzaken.css'
import { Schil } from '@/components/personeel/Schil'
import { GeenToegang } from '@/components/personeel/GeenToegang'
import { Schakelaars } from '@/components/personeel/instellingen/Schakelaars'
import { TellerKeuze } from '@/components/personeel/instellingen/TellerKeuze'
import { Foutmelding } from '@/components/lifeos/os/Foutmelding'
import { FfHero } from '@/components/lifeos/pt-dashboard/FfHero'

// /testomgeving/[club/]instellingen: de clubmanager vinkt aan welke onderdelen
// de eigen club gebruikt (opdracht Kane 31-12-2026). De regiomanager kan het
// voor elke club en ziet per club wat er uit staat.

export const metadata: Metadata = { title: 'Instellingen' }

export default async function TestInstellingen(props: PaginaProps) {
  const { toegang, laag, club, vestiging } = await openPagina(props, 'instellingen')
  if (!zietOnderdeel(laag, 'instellingen')) return <GeenToegang toegang={toegang} onderdeel="instellingen" club={club} />
  const uit = toegang.uit ?? {}
  const metTaken = vestiging !== null && !staatUit(uit, vestiging, 'taken')
  const taken = metTaken ? await haalTaken(createLifeosAdminClient(), lifeosUserId(), vestiging) : []

  return (
    <Schil toegang={toegang} actief="instellingen" club={club}>
      <FfHero beeld="binnen" klein boventitel={vestiging ? VESTIGING_LABEL[vestiging] : 'Alle vestigingen'} titel="Instellingen" />
      {vestiging ? (
        <>
        <section className="pa-paneel" aria-labelledby="pa-inst-kop">
          <h2 id="pa-inst-kop">Wat gebruikt {VESTIGING_LABEL[vestiging]}?</h2>
          <p>Een vinkje weg haalt het onderdeel uit het menu en van Vandaag, voor iedereen in de club. De gegevens blijven bewaard en komen terug als je het weer aanzet.</p>
          <Schakelaars key={vestiging} vestiging={vestiging} uit={uit[vestiging] ?? []} />
        </section>
        {taken === null ? <Foutmelding bericht="De taken konden niet geladen worden. Vernieuw de pagina." /> : taken.length > 0 ? (
          <section className="pa-paneel" aria-labelledby="pa-teller-kop">
            <h2 id="pa-teller-kop">Welke taak telt waar mee?</h2>
            <p>Vandaag en Taken hebben twee tellers: dagelijkse taken en poetstaken. Kies per taak of per lijst bij welke teller hij hoort. De taak blijft in zijn eigen lijst staan.</p>
            <TellerKeuze key={vestiging} vestiging={vestiging} taken={taken} />
          </section>
        ) : null}
        </>
      ) : (
        <ul className="pa-vest-kaarten">
          {VESTIGINGEN.map((v) => (
            <li key={v}>
              <Link href={appPad('instellingen', v)} className="pa-vest-kaart">
                <strong>{VESTIGING_LABEL[v]}</strong>
                <small>{uit[v]?.length ? `Uit: ${uit[v].map((o) => ONDERDEEL[o].titel).join(', ')}` : 'Alles staat aan'}</small>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </Schil>
  )
}
