'use client' // Error boundaries moeten Client Components zijn.

import Link from 'next/link'
import { appPad } from '@/lib/personeel/paden'

// Onverwachte fout op een pagina. De kopbalk blijft staan; geen interne details
// (de digest staat in de server-logs). Next 16.3: de herstelfunctie heet `retry`.

export default function PaFout({ retry }: { error: Error & { digest?: string }; retry: () => void }) {
  return (
    <section className="pa-melding" role="alert" aria-labelledby="pa-fout-kop">
      <h1 id="pa-fout-kop">Dit lukte even niet</h1>
      <p>De pagina kon niet geladen worden. Probeer het opnieuw. Wat je eerder hebt opgeslagen is niet weg.</p>
      <div className="ptd-acties">
        <button type="button" className="ptd-knop ptd-knop--primair" onClick={() => retry()}>Opnieuw</button>
        <Link className="ptd-knop" href={appPad(null, null)}>Naar Vandaag</Link>
      </div>
    </section>
  )
}
