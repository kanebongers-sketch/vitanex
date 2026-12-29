'use client'

import { useRef, useState } from 'react'
import { SOORTEN, SOORT_LABEL, SOORT_UITLEG, type Soort } from '@/lib/personeel/clubzaken'
import { VESTIGING_LABEL, type Vestiging } from '@/lib/personeel/vestigingen'
import { useActie } from '../useActie'

// Een clubzaak melden: storing, bestelling, declaratie of klacht.

interface Props {
  vestigingen: readonly Vestiging[]
  vestiging: Vestiging
  vandaag: string
  soort?: Soort
}

export function ClubzaakFormulier({ vestigingen, vestiging, vandaag, soort: start }: Props) {
  const { doe, bezig, fout } = useActie('clubzaken')
  const [soort, setSoort] = useState<Soort>(start ?? 'facilitair')
  const [klaar, setKlaar] = useState(false)
  const formRef = useRef<HTMLFormElement>(null)

  async function opslaan() {
    const form = formRef.current
    if (!form || !form.reportValidity()) return
    setKlaar(false)
    const f = new FormData(form)
    const ok = await doe('nieuw', {
      vestiging: f.get('vestiging'), soort, titel: f.get('titel'), omschrijving: f.get('omschrijving'),
      bedrag: f.get('bedrag'), datum: f.get('datum'), urgent: f.get('urgent') === 'on',
    })
    if (ok) { form.reset(); setKlaar(true) }
  }

  return (
    <form ref={formRef} className="pa-paneel ptd-form" onSubmit={(e) => { e.preventDefault(); void opslaan() }} aria-labelledby="pa-cz-kop">
      <h2 id="pa-cz-kop">Nieuwe melding</h2>
      <div className="ptd-keuzes" role="group" aria-label="Soort">
        {SOORTEN.map((s) => <button key={s} type="button" className="ptd-chip" aria-pressed={soort === s} onClick={() => setSoort(s)}>{SOORT_LABEL[s]}</button>)}
      </div>
      <p className="ptd-hint">{SOORT_UITLEG[soort]}</p>
      <div className="pa-velden">
        {vestigingen.length > 1 ? (
          <label className="ptd-veld">
            <span>Vestiging</span>
            <select className="ptd-invoer" name="vestiging" defaultValue={vestiging}>
              {vestigingen.map((v) => <option key={v} value={v}>{VESTIGING_LABEL[v]}</option>)}
            </select>
          </label>
        ) : <input type="hidden" name="vestiging" value={vestiging} />}
        <label className="ptd-veld">
          <span>Titel</span>
          <input className="ptd-invoer" name="titel" required maxLength={140} autoComplete="off"
            placeholder={soort === 'facilitair' ? 'Loopband 3 maakt herrie' : soort === 'inkoop' ? 'Desinfectiespray, 2 dozen' : soort === 'declaratie' ? 'Batterijen voor de weegschaal' : 'Kleedkamer was vies'} />
        </label>
        {soort === 'declaratie' ? (
          <>
            <label className="ptd-veld"><span>Bedrag</span><input className="ptd-invoer" name="bedrag" required inputMode="decimal" placeholder="12,50" autoComplete="off" /></label>
            <label className="ptd-veld"><span>Datum uitgave</span><input className="ptd-invoer" type="date" name="datum" required defaultValue={vandaag} max={vandaag} /></label>
          </>
        ) : null}
        <label className="ptd-veld pa-veld-breed">
          <span>Toelichting</span>
          <textarea className="ptd-invoer pa-tekstvak" name="omschrijving" rows={5} maxLength={4000}
            placeholder={soort === 'klacht' ? 'Wat er gebeurde en wat je al gedaan hebt. Geen adres of telefoonnummer van het lid.' : soort === 'declaratie' ? 'Waarvoor. Bewaar de bon: uploaden kan nog niet.' : 'Wat, waar, sinds wanneer.'} />
        </label>
      </div>
      {soort !== 'declaratie' ? <label className="ptd-vink"><input type="checkbox" name="urgent" /> Spoed: het kan niet wachten</label> : null}
      {fout ? <p className="ptd-fout" role="alert">{fout}</p> : null}
      {klaar ? <p className="ptd-hint" role="status">Gemeld. Je ziet de stand hieronder.</p> : null}
      <div className="ptd-acties"><button type="submit" className="ptd-knop ptd-knop--primair" disabled={bezig}>{bezig ? 'Bezig…' : 'Melden'}</button></div>
    </form>
  )
}
