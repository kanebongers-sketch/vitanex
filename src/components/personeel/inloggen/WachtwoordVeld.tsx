'use client'

import { useId, useState } from 'react'
import { Eye, EyeOff } from 'lucide-react'

// Een wachtwoordveld met een knop om te tonen wat je typt. Naam en autocomplete
// blijven gelijk, zodat een wachtwoordmanager het veld gewoon herkent.

interface Props {
  naam: string
  label: string
  autoComplete: 'current-password' | 'new-password'
  waarde?: string
  onWaarde?: (v: string) => void
  /** De foutmelding die bij dit veld hoort. */
  fout?: string | null
  /** Extra uitleg elders op de pagina, zoals de eisen aan het wachtwoord. */
  uitlegId?: string
}

export function WachtwoordVeld({ naam, label, autoComplete, waarde, onWaarde, fout, uitlegId }: Props) {
  const [open, setOpen] = useState(false)
  const id = useId()
  const foutId = `${id}-fout`
  const Icoon = open ? EyeOff : Eye
  return (
    <div className="ptd-veld">
      <label htmlFor={id}>{label}</label>
      <div className="pa-wachtwoord">
        <input id={id} className="ptd-invoer" name={naam} type={open ? 'text' : 'password'} required maxLength={128} autoComplete={autoComplete} autoCapitalize="none" spellCheck={false}
          value={waarde} onChange={onWaarde ? (e) => onWaarde(e.target.value) : undefined}
          aria-invalid={fout ? true : undefined} aria-describedby={[fout ? foutId : null, uitlegId].filter(Boolean).join(' ') || undefined} />
        <button type="button" className="pa-wachtwoord-toon" aria-pressed={open} aria-label={`${label} tonen`} aria-controls={id} onClick={() => setOpen(!open)}><Icoon aria-hidden size={20} /></button>
      </div>
      {fout ? <p id={foutId} className="ptd-fout" role="alert">{fout}</p> : null}
    </div>
  )
}
