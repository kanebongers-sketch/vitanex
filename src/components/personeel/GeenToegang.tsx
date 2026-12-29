import Link from 'next/link'
import { LAAG_LABEL, ONDERDEEL, testPad, type Laag, type Onderdeel } from '@/lib/personeel/lagen'
import { TestSchil } from './TestSchil'

// Een laag die dit onderdeel niet ziet. In de echte app is dit een 404; in de
// testomgeving zegt het eerlijk waarom, zodat Kane elke laag kan proberen.

export function GeenToegang({ laag, onderdeel }: { laag: Laag; onderdeel: Onderdeel }) {
  return (
    <TestSchil laag={laag} actief={null}>
      <section className="pa-leeg">
        <h1>{ONDERDEEL[onderdeel].titel}</h1>
        <p>De laag {LAAG_LABEL[laag].toLowerCase()} ziet dit onderdeel niet. In de echte app is dit een 404.</p>
        <Link className="ptd-knop" href={testPad(null, laag)}>Naar Vandaag</Link>
      </section>
    </TestSchil>
  )
}
