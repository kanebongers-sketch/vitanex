'use client'

import { useActie } from '../useActie'

// Een taak van de lijst halen of iemand uit dienst zetten; eerst bevestigen.

interface Props {
  onderdeel: 'taken' | 'team' | 'smartcom' | 'notities' | 'clubzaken'
  actie: 'weg' | 'uitDienst'
  id: string
  label: string
  vraag: string
}

export function WegKnop({ onderdeel, actie, id, label, vraag }: Props) {
  const { doe, bezig, fout } = useActie(onderdeel)
  return (
    <span>
      <button type="button" className="ptd-knop ptd-knop--klein pa-gevaar" disabled={bezig}
        onClick={() => { if (window.confirm(vraag)) void doe(actie, { id }) }}>
        {label}
      </button>
      {fout ? <span className="ptd-fout" role="alert"> {fout}</span> : null}
    </span>
  )
}
