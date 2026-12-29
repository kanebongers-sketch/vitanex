'use client'

import { useState } from 'react'
import type { Clubzaak } from '@/lib/personeel/clubzaken'
import { useActie } from '../useActie'

// Regiomanager: een zaak oppakken, afhandelen of (declaratie) afwijzen, met reactie.

export function StatusKnoppen({ zaak }: { zaak: Clubzaak }) {
  const { doe, bezig, fout } = useActie('clubzaken')
  const [reactie, setReactie] = useState('')
  const zet = (status: string) => void doe('status', { id: zaak.id, status, reactie })
  return (
    <div className="pa-cz-acties">
      <input className="ptd-invoer" value={reactie} onChange={(e) => setReactie(e.target.value)} maxLength={1000}
        placeholder="Reactie voor de clubmanager (optioneel)" aria-label={`Reactie op ${zaak.titel}`} />
      <div className="pa-rij">
        {zaak.status === 'open' ? <button type="button" className="ptd-knop ptd-knop--klein" disabled={bezig} onClick={() => zet('bezig')}>Oppakken</button> : null}
        <button type="button" className="ptd-knop ptd-knop--klein ptd-knop--primair" disabled={bezig} onClick={() => zet('klaar')}>{zaak.soort === 'declaratie' ? 'Goedgekeurd' : 'Afgehandeld'}</button>
        {zaak.soort === 'declaratie' || zaak.soort === 'inkoop' ? <button type="button" className="ptd-knop ptd-knop--klein" disabled={bezig} onClick={() => zet('afgewezen')}>Afwijzen</button> : null}
      </div>
      {fout ? <p className="ptd-fout" role="alert">{fout}</p> : null}
    </div>
  )
}
