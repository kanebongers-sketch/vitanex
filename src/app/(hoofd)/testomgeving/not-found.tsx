import Link from 'next/link'
import { appPad } from '@/lib/personeel/paden'

// Een adres dat niet bestaat of niet bij je club of functie hoort. Bewust een
// tekst voor allebei: we vertellen niet dat een pagina wel bestaat.

export default function PaNietGevonden() {
  return (
    <section className="pa-melding" aria-labelledby="pa-weg-kop">
      <h1 id="pa-weg-kop">Deze pagina is er niet</h1>
      <p>Het adres klopt niet, of deze pagina hoort niet bij jouw club of functie. Denk je dat je hem wel moet zien? Vraag het je clubmanager.</p>
      <Link className="ptd-knop ptd-knop--primair" href={appPad(null, null)}>Naar Vandaag</Link>
    </section>
  )
}
