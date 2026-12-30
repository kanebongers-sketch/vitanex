'use client'

import { useId, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { PLEK_LABEL, type Notitie, type Plek } from '@/lib/personeel/notities'
import { useActie } from '../useActie'

// Notitie schrijven of wijzigen, in een van de notitieboeken die deze laag ziet.
// Wijzigde iemand anders hem intussen, dan weigert de server en blijft je tekst staan.

interface Props {
  bestaand?: Notitie
  plekken: readonly Plek[]
  plek: Plek
  terug: string
}

export function NotitieFormulier({ bestaand, plekken, plek, terug }: Props) {
  const { doe, bezig, fout } = useActie('notities')
  const router = useRouter()
  // De stand waar dit formulier mee begon; verversen mag die niet stil ophogen.
  const [begonnenOp] = useState(bestaand?.bijgewerktOp)
  const kopId = useId()
  const formRef = useRef<HTMLFormElement>(null)

  async function opslaan() {
    const form = formRef.current
    if (!form || !form.reportValidity()) return
    const f = new FormData(form)
    const gegevens = { id: bestaand?.id, plek: f.get('plek'), titel: f.get('titel'), inhoud: f.get('inhoud'), vastgezet: f.get('vastgezet') === 'on', bijgewerktOp: begonnenOp }
    if (await doe(bestaand ? 'wijzig' : 'nieuw', gegevens)) router.push(terug)
  }

  return (
    <form ref={formRef} className="pa-paneel ptd-form" onSubmit={(e) => { e.preventDefault(); void opslaan() }} aria-labelledby={kopId}>
      <h2 id={kopId}>{bestaand ? 'Notitie wijzigen' : 'Nieuwe notitie'}</h2>
      <div className="pa-velden">
        {plekken.length > 1 ? (
          <label className="ptd-veld">
            <span>Notitieboek</span>
            <select className="ptd-invoer" name="plek" defaultValue={bestaand?.plek ?? plek}>
              {plekken.map((p) => <option key={p} value={p}>{PLEK_LABEL[p]}</option>)}
            </select>
          </label>
        ) : <input type="hidden" name="plek" value={plekken[0]} />}
        <label className="ptd-veld">
          <span>Titel</span>
          <input className="ptd-invoer" name="titel" required maxLength={140} defaultValue={bestaand?.titel} autoComplete="off" placeholder="Bijvoorbeeld: Code sleutelkluis" />
        </label>
        <label className="ptd-veld pa-veld-breed">
          <span>Notitie</span>
          <textarea className="ptd-invoer pa-tekstvak" name="inhoud" rows={12} maxLength={20000} defaultValue={bestaand?.inhoud}
            placeholder={'Schrijf wat het team moet weten.\nGeen medische of andere gevoelige gegevens over personen.'} />
        </label>
      </div>
      <label className="ptd-vink"><input type="checkbox" name="vastgezet" defaultChecked={bestaand?.vastgezet} /> Vastzetten: blijft bovenaan staan</label>
      {fout ? <p className="ptd-fout" role="alert">{fout}</p> : null}
      <div className="ptd-acties">
        <button type="submit" className="ptd-knop ptd-knop--primair" disabled={bezig}>{bezig ? 'Bezig…' : 'Opslaan'}</button>
        <button type="button" className="ptd-knop" disabled={bezig} onClick={() => router.push(terug)}>Annuleren</button>
      </div>
    </form>
  )
}
