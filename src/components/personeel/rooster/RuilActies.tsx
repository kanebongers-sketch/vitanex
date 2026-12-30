'use client'

import { useState, type FormEvent } from 'react'
import { BevestigKnop } from '../BevestigKnop'
import { useActie } from '../useActie'

// Knoppen bij ruilen: aanbieden met een korte toelichting, overnemen,
// intrekken (trainer) en beslissen (leiding).

function Fout({ fout }: { fout: string | null }) {
  return fout ? <span className="ptd-fout" role="alert">{fout}</span> : null
}

export function AanbiedKnop({ dienstId, medewerkerId }: { dienstId: string; medewerkerId: string }) {
  const { doe, bezig, fout } = useActie('rooster')
  const [open, setOpen] = useState(false)
  async function bied(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const f = new FormData(e.currentTarget)
    if (await doe('ruilAanbieden', { dienstId, medewerkerId, opmerking: f.get('opmerking') })) setOpen(false)
  }
  if (!open) return <span className="pa-mens-acties"><button type="button" className="ptd-knop ptd-knop--klein" onClick={() => setOpen(true)}>Ruilen</button></span>
  return (
    <form className="pa-ruil-form" onSubmit={(e) => void bied(e)}>
      <label className="ptd-veld"><span>Toelichting voor collega&apos;s (optioneel)</span><input className="ptd-invoer" name="opmerking" maxLength={300} autoComplete="off" autoFocus /></label>
      <span className="pa-mens-acties pa-links">
        <button type="submit" className="ptd-knop ptd-knop--klein ptd-knop--primair" disabled={bezig}>{bezig ? 'Bezig…' : 'Aanbieden'}</button>
        <button type="button" className="ptd-tekstknop" onClick={() => setOpen(false)}>Annuleren</button>
      </span>
      <Fout fout={fout} />
    </form>
  )
}

export function OverneemKnop({ id, medewerkerId }: { id: string; medewerkerId: string }) {
  const { doe, bezig, fout } = useActie('rooster')
  return (
    <span className="pa-mens-acties">
      <BevestigKnop label="Overnemen" className="ptd-knop ptd-knop--klein ptd-knop--primair" vraag="Deze dienst overnemen?" bevestig="Overnemen" bezig={bezig} onBevestig={() => doe('ruilOvernemen', { id, medewerkerId })} />
      <Fout fout={fout} />
    </span>
  )
}

export function IntrekKnop({ id }: { id: string }) {
  const { doe, bezig, fout } = useActie('rooster')
  return (
    <span className="pa-mens-acties">
      <BevestigKnop label="Intrekken" className="ptd-knop ptd-knop--klein" vraag="Doe je de dienst toch zelf?" bevestig="Intrekken" bezig={bezig} onBevestig={() => doe('ruilIntrekken', { id })} />
      <Fout fout={fout} />
    </span>
  )
}

/** Goedkeuren kan pas als een collega de dienst wil overnemen. */
export function BeslisKnoppen({ id, overgenomen }: { id: string; overgenomen: boolean }) {
  const { doe, bezig, fout } = useActie('rooster')
  return (
    <span className="pa-mens-acties">
      {overgenomen ? <button type="button" className="ptd-knop ptd-knop--klein ptd-knop--primair" disabled={bezig} onClick={() => void doe('ruilBeslis', { id, goed: true })}>Goedkeuren</button> : null}
      <BevestigKnop label="Afwijzen" className="ptd-knop ptd-knop--klein pa-gevaar" vraag="Ruil afwijzen? De dienst blijft zoals hij is." bevestig="Afwijzen" bezig={bezig} onBevestig={() => doe('ruilBeslis', { id, goed: false })} />
      <Fout fout={fout} />
    </span>
  )
}
