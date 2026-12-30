'use client'

import { useState } from 'react'
import type { Taak } from '@/lib/personeel/taken'
import { wanneerTekst } from '@/lib/personeel/taken-weergave'
import { TaakFormulier } from './TaakFormulier'
import { WegKnop } from './WegKnop'

/** Een taak in de lijst om te beheren: Wijzigen klapt het formulier open. */
export function TaakRij({ taak }: { taak: Taak }) {
  const [open, setOpen] = useState(false)
  if (open) return <li className="pa-taak-open"><TaakFormulier vestiging={taak.vestiging} bestaand={taak} klaarMet={() => setOpen(false)} /></li>
  return (
    <li className="pa-taak-rij">
      <span className="pa-taak-tekst">
        <span>{taak.titel}</span>
        <small>{wanneerTekst(taak)}{taak.uitleg ? ` · ${taak.uitleg}` : ''}</small>
      </span>
      <span className="pa-taak-acties">
        <button type="button" className="ptd-knop ptd-knop--klein" onClick={() => setOpen(true)} aria-label={`${taak.titel} wijzigen`}>Wijzigen</button>
        <WegKnop onderdeel="taken" actie="weg" id={taak.id} label="Weg" vraag={`"${taak.titel}" van de lijst halen? Wat al is afgevinkt blijft bewaard.`} />
      </span>
    </li>
  )
}
