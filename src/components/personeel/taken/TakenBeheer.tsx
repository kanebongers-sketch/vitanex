import Link from 'next/link'
import type { Laag } from '@/lib/personeel/lagen'
import { appPad } from '@/lib/personeel/paden'
import type { Taak } from '@/lib/personeel/taken'
import { VESTIGING_LABEL, type Vestiging } from '@/lib/personeel/vestigingen'
import { TakenLijst } from '../inrichten/StapLijsten'
import { TaakFormulier } from '../inrichten/TaakFormulier'

// Beheren op de takenpagina: de lijst van de eigen club aanpassen, met dezelfde
// formulieren als het inrichten. Voor de clubmanager en de regiomanager.

export function TakenBeheer({ taken, vestiging }: { taken: Taak[]; vestiging: Vestiging }) {
  return (
    <>
      <p className="ptd-hint">Wat je hier wijzigt staat meteen op de lijst van {VESTIGING_LABEL[vestiging]}, ook op de clubcomputer.</p>
      <TakenLijst taken={taken} vestiging={vestiging} />
      <TaakFormulier key={vestiging} vestiging={vestiging} />
    </>
  )
}

export function TakenLeeg({ vestiging, laag }: { vestiging: Vestiging; laag: Laag }) {
  const beheert = laag === 'regio' || laag === 'clubmanager'
  return (
    <section className="pa-leeg">
      <h2>Nog geen taken in {VESTIGING_LABEL[vestiging]}</h2>
      <p>
        {laag === 'regio' ? 'Zet de dagelijkse taken, de afsluitronde en het poetsrooster klaar, of neem bij Inrichten de lijst van een andere vestiging over.'
          : beheert ? 'Zet de dagelijkse taken, de afsluitronde en het poetsrooster klaar. Daarna kan het team ze hier afvinken.'
            : 'De clubmanager zet de taken klaar. Daarna vink je ze hier af.'}
      </p>
      {beheert ? (
        <div className="pa-rij">
          <Link className="ptd-knop ptd-knop--primair" href={appPad('taken', vestiging, { weergave: 'beheren' })}>Taken toevoegen</Link>
          {laag === 'regio' ? <Link className="ptd-knop" href={appPad('inrichten', vestiging, { stap: 'taken' })}>Lijst overnemen</Link> : null}
        </div>
      ) : null}
    </section>
  )
}
