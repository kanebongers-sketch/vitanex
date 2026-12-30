'use client'

import type { FormEvent } from 'react'
import { BevestigKnop } from '../BevestigKnop'
import { useActie } from '../useActie'

// Knoppen bij een melding: beter melden, een foute ziekmelding weghalen,
// verlof goedkeuren, afwijzen of annuleren (leiding) en intrekken (aanvrager).

function Fout({ fout }: { fout: string | null }) {
  return fout ? <span className="ptd-fout" role="alert">{fout}</span> : null
}

export function BeterKnop({ id, van, vandaag }: { id: string; van: string; vandaag: string }) {
  const { doe, bezig, fout } = useActie('afwezig')
  function meld(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    void doe('beter', { id, datum: new FormData(e.currentTarget).get('datum') })
  }
  return (
    <form className="pa-beter-form" onSubmit={meld}>
      <label className="ptd-veld"><span>Weer beter vanaf</span><input className="ptd-invoer" type="date" name="datum" required min={van} defaultValue={vandaag < van ? van : vandaag} /></label>
      <button type="submit" className="ptd-knop ptd-knop--klein ptd-knop--primair" disabled={bezig}>Beter melden</button>
      <Fout fout={fout} />
    </form>
  )
}

export function BesluitKnoppen({ id }: { id: string }) {
  const { doe, bezig, fout } = useActie('afwezig')
  return (
    <span className="pa-mens-acties">
      <button type="button" className="ptd-knop ptd-knop--klein ptd-knop--primair" disabled={bezig} onClick={() => void doe('beslis', { id, goed: true })}>Goedkeuren</button>
      <BevestigKnop label="Afwijzen" className="ptd-knop ptd-knop--klein pa-gevaar" vraag="Verlof afwijzen?" bevestig="Afwijzen" bezig={bezig} onBevestig={() => doe('beslis', { id, goed: false })} />
      <Fout fout={fout} />
    </span>
  )
}

const WEG = {
  intrekken: { label: 'Intrekken', vraag: 'Je verlofaanvraag intrekken?', bevestig: 'Intrekken' },
  annuleer: { label: 'Verlof annuleren', vraag: 'Verlof annuleren? Diensten die open staan plan je zelf weer in.', bevestig: 'Verlof annuleren' },
  ziekWeg: { label: 'Klopt niet, weghalen', vraag: 'Ziekmelding weghalen? Diensten die open staan plan je zelf weer in.', bevestig: 'Weghalen' },
} as const

export function WegKnop({ id, actie }: { id: string; actie: keyof typeof WEG }) {
  const { doe, bezig, fout } = useActie('afwezig')
  return (
    <span className="pa-mens-acties">
      <BevestigKnop {...WEG[actie]} className={actie === 'intrekken' ? 'ptd-knop ptd-knop--klein' : 'ptd-tekstknop pa-gevaar'} bezig={bezig} onBevestig={() => doe(actie, { id })} />
      <Fout fout={fout} />
    </span>
  )
}
