'use client'

import { useRef, useState } from 'react'
import { SOORT_LABEL, type Route } from '@/lib/personeel/clubzaken'
import { useActie } from '../useActie'

// Regiomanager: per soort clubzaak wie het mag afhandelen en welke adressen
// elke nieuwe melding per mail krijgen (opdracht Kane 29-12-2026).

interface Props {
  route: Route
  mensen: readonly { id: string; naam: string; rol: string }[]
}

export function RouteFormulier({ route, mensen }: Props) {
  const { doe, bezig, fout } = useActie('clubzaken')
  const [klaar, setKlaar] = useState(false)
  const formRef = useRef<HTMLFormElement>(null)
  const id = `pa-route-${route.soort}`

  async function opslaan() {
    const form = formRef.current
    if (!form) return
    setKlaar(false)
    const f = new FormData(form)
    if (await doe('route', { soort: route.soort, emails: f.get('emails'), behandelaars: f.getAll('behandelaar') })) setKlaar(true)
  }

  return (
    <form ref={formRef} className="pa-paneel ptd-form pa-route" onSubmit={(e) => { e.preventDefault(); void opslaan() }} aria-labelledby={id}>
      <h3 id={id}>{SOORT_LABEL[route.soort]}</h3>
      <label className="ptd-veld">
        <span>Mailen naar (hooguit 5, gescheiden door komma)</span>
        <input className="ptd-invoer" name="emails" defaultValue={route.emails.join(', ')} autoComplete="off" inputMode="email" placeholder="facilitair@fitfactory.nl" />
      </label>
      <fieldset className="pa-route-mensen">
        <legend>Mag afhandelen (naast jou)</legend>
        {mensen.length === 0 ? <p className="ptd-hint">Nog geen clubmanagers of eigenaren. Voeg ze toe bij Team.</p> : null}
        {mensen.map((m) => (
          <label key={m.id} className="ptd-vink">
            <input type="checkbox" name="behandelaar" value={m.id} defaultChecked={route.behandelaars.includes(m.id)} /> {m.naam} <small>{m.rol}</small>
          </label>
        ))}
      </fieldset>
      {fout ? <p className="ptd-fout" role="alert">{fout}</p> : null}
      {klaar ? <p className="ptd-hint" role="status">Opgeslagen.</p> : null}
      <div className="ptd-acties"><button type="submit" className="ptd-knop" disabled={bezig}>{bezig ? 'Bezig…' : 'Opslaan'}</button></div>
    </form>
  )
}
