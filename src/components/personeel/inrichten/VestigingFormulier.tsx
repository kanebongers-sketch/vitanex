'use client'

import { useRef, useState } from 'react'
import { DAGEN, DAG_LABEL, type VestigingGegevens, type Week } from '@/lib/personeel/inrichten'
import { VESTIGING_LABEL } from '@/lib/personeel/vestigingen'
import { useActie } from '../useActie'

// Stap 1 van de intake: de gegevens van een vestiging nalopen en bevestigen.
// Openingstijden en bemande uren per dag; een lege dag is dicht.

interface Props {
  gegevens: VestigingGegevens
}

function weekUit(f: FormData, naam: string): Week {
  const w: Week = {}
  for (const d of DAGEN) w[d] = [String(f.get(`${naam}-${d}-van`) ?? ''), String(f.get(`${naam}-${d}-tot`) ?? '')]
  return w
}

export function VestigingFormulier({ gegevens: g }: Props) {
  const { doe, bezig, fout } = useActie('inrichten')
  const [klaar, setKlaar] = useState<string | null>(null)
  const formRef = useRef<HTMLFormElement>(null)

  async function opslaan(bevestigen: boolean) {
    if (!formRef.current) return
    setKlaar(null)
    const f = new FormData(formRef.current)
    const ok = await doe('vestiging', {
      vestiging: g.vestiging, adres: f.get('adres'), telefoon: f.get('telefoon'), email: f.get('email'),
      openingstijden: weekUit(f, 'open'), bemand: weekUit(f, 'bemand'), bevestigen,
    })
    if (ok) setKlaar(bevestigen ? `${VESTIGING_LABEL[g.vestiging]} is bevestigd.` : 'Opgeslagen.')
  }

  return (
    <form ref={formRef} className="ptd-form pa-paneel" onSubmit={(e) => { e.preventDefault(); void opslaan(true) }} aria-labelledby="pa-vest-form-kop">
      <h2 id="pa-vest-form-kop">{VESTIGING_LABEL[g.vestiging]}</h2>
      <p className="ptd-hint">
        {g.gecontroleerdOp ? 'Deze vestiging is bevestigd. Pas aan wat niet meer klopt.' : 'Overgenomen uit wat al in de database stond. Loop het na en bevestig.'}
      </p>
      <div className="pa-velden">
        <label className="ptd-veld pa-veld-breed">
          <span>Adres</span>
          <input className="ptd-invoer" name="adres" maxLength={160} defaultValue={g.adres ?? ''} placeholder="Straat 1, 1234 AB Plaats" autoComplete="off" />
        </label>
        <label className="ptd-veld">
          <span>Telefoon</span>
          <input className="ptd-invoer" name="telefoon" type="tel" maxLength={30} defaultValue={g.telefoon ?? ''} autoComplete="off" />
        </label>
        <label className="ptd-veld">
          <span>E-mail</span>
          <input className="ptd-invoer" name="email" type="email" maxLength={120} defaultValue={g.email ?? ''} autoComplete="off" />
        </label>
      </div>

      <fieldset className="pa-tijden">
        <legend className="ptd-label">Openingstijden en bemande uren</legend>
        <div className="pa-tijd-rij pa-tijd-rij--kop" aria-hidden="true">
          <span>Dag</span><span>Open</span><span>Dicht</span><span>Bemand van</span><span>Bemand tot</span>
        </div>
        {DAGEN.map((d) => (
          <div key={d} className="pa-tijd-rij">
            <span>{DAG_LABEL[d]}</span>
            <input className="ptd-invoer" type="time" step={900} name={`open-${d}-van`} defaultValue={g.openingstijden[d]?.[0] ?? ''} aria-label={`${DAG_LABEL[d]} open`} />
            <input className="ptd-invoer" type="time" step={900} name={`open-${d}-tot`} defaultValue={g.openingstijden[d]?.[1] ?? ''} aria-label={`${DAG_LABEL[d]} dicht`} />
            <input className="ptd-invoer" type="time" step={900} name={`bemand-${d}-van`} defaultValue={g.bemand[d]?.[0] ?? ''} aria-label={`${DAG_LABEL[d]} bemand van`} />
            <input className="ptd-invoer" type="time" step={900} name={`bemand-${d}-tot`} defaultValue={g.bemand[d]?.[1] ?? ''} aria-label={`${DAG_LABEL[d]} bemand tot`} />
          </div>
        ))}
        <p className="ptd-hint">Laat een dag leeg als de club dan dicht is. Bemande uren mag je leeg laten als die er niet zijn.</p>
      </fieldset>

      {fout ? <p className="ptd-fout" role="alert">{fout}</p> : null}
      {klaar ? <p className="ptd-hint pa-status-af" role="status">{klaar}</p> : null}
      <div className="ptd-acties">
        <button type="submit" className="ptd-knop ptd-knop--primair" disabled={bezig}>{bezig ? 'Bezig…' : 'Klopt, bevestigen'}</button>
        <button type="button" className="ptd-knop" disabled={bezig} onClick={() => void opslaan(false)}>Alleen opslaan</button>
      </div>
    </form>
  )
}
