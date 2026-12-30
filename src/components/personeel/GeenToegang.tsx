import Link from 'next/link'
import { menuClub, testSessie } from '@/lib/personeel/club-keuze'
import { LAAG_LABEL, ONDERDEEL, type Laag, type Onderdeel } from '@/lib/personeel/lagen'
import type { Plek } from '@/lib/personeel/notities'
import { appPad } from '@/lib/personeel/paden'
import { TestSchil } from './TestSchil'

// Een laag die dit onderdeel niet ziet. In de echte app is dit een 404; in de
// testomgeving zegt het eerlijk waarom, zodat Kane elke laag kan proberen.

export function GeenToegang({ laag, onderdeel, club }: { laag: Laag; onderdeel: Onderdeel; club: Plek | null }) {
  return (
    <TestSchil laag={laag} actief={null} club={club}>
      <section className="pa-leeg">
        <h1>{ONDERDEEL[onderdeel].titel}</h1>
        <p>De laag {LAAG_LABEL[laag].toLowerCase()} ziet dit onderdeel niet. In de echte app is dit een 404.</p>
        <Link className="ptd-knop" href={appPad(null, laag, menuClub(testSessie(laag), club))}>Naar Vandaag</Link>
      </section>
    </TestSchil>
  )
}
