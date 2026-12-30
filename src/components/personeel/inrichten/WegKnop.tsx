'use client'

import { BevestigKnop } from '../BevestigKnop'
import { useActie } from '../useActie'

// Iets weghalen of iemand uit dienst zetten; de knop vraagt het eerst na.

interface Props {
  onderdeel: 'taken' | 'team' | 'smartcom' | 'notities' | 'clubzaken'
  actie: 'weg' | 'uitDienst' | 'notitieWeg'
  id: string
  label: string
  vraag: string
}

export function WegKnop({ onderdeel, actie, id, label, vraag }: Props) {
  const { doe, bezig, fout } = useActie(onderdeel)
  return (
    <span>
      <BevestigKnop className="ptd-knop ptd-knop--klein pa-gevaar" label={label} vraag={vraag} bevestig={`Ja, ${label.toLowerCase()}`} bezig={bezig} onBevestig={() => doe(actie, { id })} />
      {fout ? <span className="ptd-fout" role="alert"> {fout}</span> : null}
    </span>
  )
}
