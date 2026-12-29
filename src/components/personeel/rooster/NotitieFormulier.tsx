'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useState, type FormEvent } from 'react'
import { VESTIGING_LABEL, type Vestiging } from '@/lib/personeel/vestigingen'
import { useActie } from '../useActie'

// Een mededeling of "Geen afspraken" in het rooster, zoals in de agenda van Someren.

interface Props {
  vestiging: Vestiging
  datum: string
  terug: string
}

export function NotitieFormulier({ vestiging, datum, terug }: Props) {
  const router = useRouter()
  const { doe, bezig, fout } = useActie('rooster')
  const [soort, setSoort] = useState<'mededeling' | 'geen_afspraken'>('mededeling')
  const [heleDag, setHeleDag] = useState(false)

  async function opslaan(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const f = new FormData(e.currentTarget)
    const ok = await doe('notitie', {
      vestiging, soort, datum: f.get('datum'), tekst: f.get('tekst'),
      van: heleDag ? null : f.get('van'), tot: heleDag ? null : f.get('tot'),
    })
    if (ok) router.push(terug)
  }

  return (
    <form className="ptd-form pa-paneel" onSubmit={(e) => void opslaan(e)} aria-labelledby="pa-notitie-kop">
      <h2 id="pa-notitie-kop">Mededeling in het rooster van {VESTIGING_LABEL[vestiging]}</h2>
      <div className="ptd-keuzes" role="radiogroup" aria-label="Soort">
        <button type="button" className="ptd-chip" aria-pressed={soort === 'mededeling'} onClick={() => setSoort('mededeling')}>Mededeling</button>
        <button type="button" className="ptd-chip" aria-pressed={soort === 'geen_afspraken'} onClick={() => setSoort('geen_afspraken')}>Geen afspraken</button>
      </div>
      <div className="pa-velden">
        <label className="ptd-veld">
          <span>Datum</span>
          <input className="ptd-invoer" type="date" name="datum" required defaultValue={datum} />
        </label>
        {!heleDag ? (
          <>
            <label className="ptd-veld"><span>Van</span><input className="ptd-invoer" type="time" name="van" step={900} required defaultValue="09:00" /></label>
            <label className="ptd-veld"><span>Tot</span><input className="ptd-invoer" type="time" name="tot" step={900} required defaultValue="10:00" /></label>
          </>
        ) : null}
        <label className="ptd-vink pa-veld-breed">
          <input type="checkbox" checked={heleDag} onChange={(e) => setHeleDag(e.target.checked)} /> Hele dag
        </label>
        <label className="ptd-veld pa-veld-breed">
          <span>{soort === 'mededeling' ? 'Tekst' : 'Toelichting (optioneel)'}</span>
          <input className="ptd-invoer" name="tekst" maxLength={200} required={soort === 'mededeling'} placeholder={soort === 'mededeling' ? 'Bijvoorbeeld: laatste dag actie inschrijven zonder contract' : 'Bijvoorbeeld: teamoverleg'} />
        </label>
      </div>
      {fout ? <p className="ptd-fout" role="alert">{fout}</p> : null}
      <div className="ptd-acties">
        <button type="submit" className="ptd-knop ptd-knop--primair" disabled={bezig}>{bezig ? 'Opslaan…' : 'Opslaan'}</button>
        <Link className="ptd-knop" href={terug}>Annuleren</Link>
      </div>
    </form>
  )
}
