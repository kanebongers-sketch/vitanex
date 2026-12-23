'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'

// Een vestiging toevoegen of aanpassen: naam, actief, vaste kosten per maand en
// de namen waaronder Sportivity deze vestiging schrijft (voor de import).

export interface VestigingView {
  id: string | null
  naam: string
  actief: boolean
  vasteKostenMaand: number
  sportivityNamen: string[]
}

export function VestigingBeheer({ code, v }: { code: string; v: VestigingView }) {
  const router = useRouter()
  const [naam, setNaam] = useState(v.naam)
  const [actief, setActief] = useState(v.actief)
  const [kosten, setKosten] = useState(v.vasteKostenMaand ? String(v.vasteKostenMaand / 100).replace('.', ',') : '')
  const [namen, setNamen] = useState(v.sportivityNamen.join(', '))
  const [bezig, setBezig] = useState(false)
  const [fout, setFout] = useState<string | null>(null)

  async function opslaan() {
    const cent = kosten.trim() === '' ? 0 : Math.round(Number(kosten.replace(',', '.')) * 100)
    if (Number.isNaN(cent)) return setFout('Vul de vaste kosten in als bedrag.')
    setBezig(true)
    setFout(null)
    const res = await fetch(`/api/pt/${encodeURIComponent(code)}/financials/vestigingen`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id: v.id, naam, actief, vasteKostenMaand: cent, sportivityNamen: namen.split(',').map((x) => x.trim()).filter(Boolean) }),
    }).catch(() => null)
    setBezig(false)
    if (!res?.ok) {
      const j: unknown = res ? await res.json().catch(() => null) : null
      const f = typeof j === 'object' && j !== null ? (j as { fout?: unknown }).fout : null
      return setFout(typeof f === 'string' ? f : 'Opslaan is niet gelukt.')
    }
    if (!v.id) {
      setNaam('')
      setKosten('')
      setNamen('')
    }
    router.refresh()
  }

  return (
    <div className="finx-beheer">
      <div className="finx-kolommen">
        <label className="finx-veld"><span>Naam</span><input value={naam} onChange={(e) => setNaam(e.target.value)} maxLength={80} /></label>
        <label className="finx-veld"><span>Vaste kosten per maand (€, excl. btw)</span><input inputMode="decimal" value={kosten} onChange={(e) => setKosten(e.target.value)} placeholder="0" /></label>
        <label className="finx-veld"><span>Namen in Sportivity (met komma)</span><input value={namen} onChange={(e) => setNamen(e.target.value)} placeholder="bijv. fit factory budel" /></label>
        <label className="finx-veld finx-vink"><input type="checkbox" checked={actief} onChange={(e) => setActief(e.target.checked)} /> <span>Actief</span></label>
      </div>
      <div className="ptd-acties">
        <button type="button" className="ptd-knop ptd-knop--primair" disabled={bezig || naam.trim() === ''} onClick={() => void opslaan()}>{v.id ? 'Opslaan' : 'Vestiging toevoegen'}</button>
      </div>
      {fout ? <p className="ptd-fout" role="alert">{fout}</p> : null}
    </div>
  )
}
