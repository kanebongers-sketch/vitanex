'use client'

import { useActie } from '../useActie'

// Knoppen bij een melding: beter melden (vandaag) of verlof goedkeuren/afwijzen.

export function BeterKnop({ id, vandaag }: { id: string; vandaag: string }) {
  const { doe, bezig, fout } = useActie('afwezig')
  return (
    <span className="pa-mens-acties">
      <button type="button" className="ptd-knop ptd-knop--klein ptd-knop--primair" disabled={bezig} onClick={() => void doe('beter', { id, datum: vandaag })}>
        Beter melden
      </button>
      {fout ? <span className="ptd-fout" role="alert">{fout}</span> : null}
    </span>
  )
}

export function BesluitKnoppen({ id }: { id: string }) {
  const { doe, bezig, fout } = useActie('afwezig')
  return (
    <span className="pa-mens-acties">
      <button type="button" className="ptd-knop ptd-knop--klein ptd-knop--primair" disabled={bezig} onClick={() => void doe('beslis', { id, goed: true })}>Goedkeuren</button>
      <button type="button" className="ptd-knop ptd-knop--klein pa-gevaar" disabled={bezig}
        onClick={() => { if (window.confirm('Verlof afwijzen?')) void doe('beslis', { id, goed: false }) }}>Afwijzen</button>
      {fout ? <span className="ptd-fout" role="alert">{fout}</span> : null}
    </span>
  )
}
