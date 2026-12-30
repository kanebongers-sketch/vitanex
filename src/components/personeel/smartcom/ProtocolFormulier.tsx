'use client'

import { useId, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { SMARTCOM_HOOFDSTUKKEN } from '@/lib/personeel/lagen'
import type { Protocol } from '@/lib/personeel/smartcom-opslag'
import { BevestigKnop } from '../BevestigKnop'
import { useActie } from '../useActie'

// Protocol schrijven of wijzigen (regiomanager). Opslaan als concept of
// publiceren; bij een gepubliceerd protocol kan "Nieuwe versie" iedereen
// opnieuw laten lezen. Uit Smartcom halen is een aparte knop die het navraagt.
// Wijzigde iemand anders het intussen, dan weigert de server en blijft je tekst staan.

interface Props {
  bestaand?: Protocol
  hoofdstuk?: string
  terug: string
}

export function ProtocolFormulier({ bestaand, hoofdstuk, terug }: Props) {
  const { doe, bezig, fout } = useActie('smartcom')
  const router = useRouter()
  const [nieuweVersie, setNieuweVersie] = useState(false)
  // De stand waar dit formulier mee begon; verversen mag die niet stil ophogen.
  const [begonnenOp] = useState(bestaand?.bijgewerktOp)
  const kopId = useId()
  const formRef = useRef<HTMLFormElement>(null)

  async function opslaan(publiceren: boolean, depubliceren = false) {
    const form = formRef.current
    if (!form || !form.reportValidity()) return
    const f = new FormData(form)
    const gegevens = {
      id: bestaand?.id, hoofdstuk: f.get('hoofdstuk'), titel: f.get('titel'), inhoud: f.get('inhoud'),
      belangrijk: f.get('belangrijk') === 'on', gepubliceerd: publiceren, nieuweVersie, bijgewerktOp: begonnenOp, depubliceren,
    }
    if (await doe(bestaand ? 'wijzig' : 'nieuw', gegevens)) router.push(terug)
  }

  return (
    <form ref={formRef} className="pa-paneel ptd-form" onSubmit={(e) => { e.preventDefault(); void opslaan(true) }} aria-labelledby={kopId}>
      <h2 id={kopId}>{bestaand ? 'Protocol wijzigen' : 'Nieuw protocol'}</h2>
      <div className="pa-velden">
        <label className="ptd-veld">
          <span>Hoofdstuk</span>
          <select className="ptd-invoer" name="hoofdstuk" defaultValue={bestaand?.hoofdstuk ?? hoofdstuk ?? SMARTCOM_HOOFDSTUKKEN[0]}>
            {SMARTCOM_HOOFDSTUKKEN.map((h) => <option key={h} value={h}>{h}</option>)}
          </select>
        </label>
        <label className="ptd-veld">
          <span>Titel</span>
          <input className="ptd-invoer" name="titel" required maxLength={140} defaultValue={bestaand?.titel} autoComplete="off" />
        </label>
        <label className="ptd-veld pa-veld-breed">
          <span>Inhoud</span>
          <textarea className="ptd-invoer pa-tekstvak" name="inhoud" rows={14} maxLength={20000} defaultValue={bestaand?.inhoud}
            placeholder={'Stap voor stap, een regel per stap.\nLaat een lege regel tussen alinea\'s.'} />
        </label>
      </div>
      <label className="ptd-vink"><input type="checkbox" name="belangrijk" defaultChecked={bestaand?.belangrijk} /> Belangrijk: bovenaan en iedereen moet het lezen</label>
      {bestaand?.gepubliceerd ? (
        <label className="ptd-vink"><input type="checkbox" checked={nieuweVersie} onChange={(e) => setNieuweVersie(e.target.checked)} /> Nieuwe versie: iedereen moet het opnieuw lezen</label>
      ) : null}
      {fout ? <p className="ptd-fout" role="alert">{fout}</p> : null}
      <div className="ptd-acties">
        <button type="submit" className="ptd-knop ptd-knop--primair" disabled={bezig}>{bezig ? 'Bezig…' : bestaand?.gepubliceerd ? 'Opslaan' : 'Publiceren'}</button>
        {bestaand?.gepubliceerd ? (
          <BevestigKnop className="ptd-knop" label="Van Smartcom halen" vraag="Het team ziet dit protocol dan niet meer. Je tekst blijft bewaard als concept." bevestig="Ja, eraf halen" bezig={bezig} onBevestig={() => opslaan(false, true)} />
        ) : (
          <button type="button" className="ptd-knop" disabled={bezig} onClick={() => void opslaan(false)}>Opslaan als concept</button>
        )}
        <button type="button" className="ptd-knop" disabled={bezig} onClick={() => router.push(terug)}>Annuleren</button>
      </div>
    </form>
  )
}
