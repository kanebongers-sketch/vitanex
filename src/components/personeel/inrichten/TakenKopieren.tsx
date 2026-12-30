'use client'

import { useState, type FormEvent } from 'react'
import { VESTIGING_LABEL, type Vestiging } from '@/lib/personeel/vestigingen'
import { useActie } from '../useActie'

// Stap 3 sneller: de takenlijst van een vestiging overnemen in vestigingen die
// nog niets hebben. De server telt zelf na wat er echt gekopieerd is. Vestigingen met taken staan er niet bij (geen dubbele taken).

interface Props {
  van: Vestiging
  aantal: number
  leeg: Vestiging[]
}

export function TakenKopieren({ van, aantal, leeg }: Props) {
  const { doe, bezig, fout } = useActie('inrichten')
  const [klaar, setKlaar] = useState<string | null>(null)

  async function kopieer(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    setKlaar(null)
    const naar = new FormData(e.currentTarget).getAll('naar')
    const r = await doe('takenKopieren', { van, naar })
    if (!r) return
    const n = Number(r.vestigingen)
    const over = Number(r.overgeslagen) > 0 ? ' Een vestiging die al taken had is overgeslagen.' : ''
    setKlaar(`${Number(r.taken)} taken gekopieerd naar ${n} ${n === 1 ? 'vestiging' : 'vestigingen'}.${over} Pas daar aan wat anders is.`)
  }

  if (leeg.length === 0) return klaar ? <p className="ptd-hint pa-status-af" role="status">{klaar}</p> : null
  return (
    <form className="ptd-form pa-paneel" onSubmit={(e) => void kopieer(e)} aria-labelledby="pa-kopieer-kop">
      <h2 id="pa-kopieer-kop">Takenlijst overnemen</h2>
      <p className="ptd-hint">Kopieer de {aantal} {aantal === 1 ? 'taak' : 'taken'} van {VESTIGING_LABEL[van]} naar vestigingen die nog geen taken hebben.</p>
      <fieldset className="pa-velden">
        <legend className="ptd-label">Naar</legend>
        {leeg.map((v) => (
          <label key={v} className="ptd-vink">
            <input type="checkbox" name="naar" value={v} /> {VESTIGING_LABEL[v]}
          </label>
        ))}
      </fieldset>
      {fout ? <p className="ptd-fout" role="alert">{fout}</p> : null}
      {klaar ? <p className="ptd-hint pa-status-af" role="status">{klaar}</p> : null}
      <div className="ptd-acties">
        <button type="submit" className="ptd-knop ptd-knop--primair" disabled={bezig}>{bezig ? 'Bezig…' : 'Kopiëren'}</button>
      </div>
    </form>
  )
}
