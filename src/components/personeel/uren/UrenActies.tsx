'use client'

import { useState, type FormEvent } from 'react'
import { useActie } from '../useActie'

// Uren doorgeven per dienst (trainer), goedkeuren (leiding) en exporteren of
// als verwerkt markeren (regiomanager).

interface Dienst {
  id: string
  begin: string
  eind: string
  pauzeMin: number
  opmerking: string | null
  doorgegeven: boolean
}

export function UrenRegel({ d }: { d: Dienst }) {
  const { doe, bezig, fout } = useActie('uren')
  const [klaar, setKlaar] = useState(false)
  async function opslaan(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const f = new FormData(e.currentTarget)
    setKlaar((await doe('doorgeven', { id: d.id, begin: f.get('begin'), eind: f.get('eind'), pauzeMin: f.get('pauze'), opmerking: f.get('opmerking') })) !== null)
  }
  return (
    <form className="pa-uren-form" onSubmit={opslaan}>
      <label className="ptd-veld"><span>Begin</span><input className="ptd-invoer" type="time" name="begin" required defaultValue={d.begin} /></label>
      <label className="ptd-veld"><span>Eind</span><input className="ptd-invoer" type="time" name="eind" required defaultValue={d.eind} /></label>
      <label className="ptd-veld"><span>Pauze (min)</span><input className="ptd-invoer" type="number" name="pauze" min={0} max={240} step={5} defaultValue={d.pauzeMin} inputMode="numeric" /></label>
      <label className="ptd-veld pa-uren-opm"><span>Opmerking</span><input className="ptd-invoer" name="opmerking" maxLength={300} defaultValue={d.opmerking ?? ''} autoComplete="off" /></label>
      <button type="submit" className="ptd-knop ptd-knop--klein ptd-knop--primair" disabled={bezig}>{d.doorgegeven || klaar ? 'Bijwerken' : 'Doorgeven'}</button>
      {klaar ? <span className="pa-status-af" role="status">Opgeslagen</span> : null}
      {fout ? <span className="ptd-fout" role="alert">{fout}</span> : null}
    </form>
  )
}

export function GoedkeurKnop({ ids, label }: { ids: readonly string[]; label: string }) {
  const { doe, bezig, fout } = useActie('uren')
  return (
    <span className="pa-mens-acties">
      <button type="button" className="ptd-knop ptd-knop--klein ptd-knop--primair" disabled={bezig || ids.length === 0} onClick={() => void doe('goedkeuren', { ids })}>{label}</button>
      {fout ? <span className="ptd-fout" role="alert">{fout}</span> : null}
    </span>
  )
}

export function TerugKnop({ id }: { id: string }) {
  const { doe, bezig, fout } = useActie('uren')
  return (
    <span className="pa-mens-acties">
      <button type="button" className="ptd-tekstknop" disabled={bezig} onClick={() => void doe('terug', { id })}>Goedkeuring terugdraaien</button>
      {fout ? <span className="ptd-fout" role="alert">{fout}</span> : null}
    </span>
  )
}

export function ExportKnoppen({ csv, bestand, ids }: { csv: string; bestand: string; ids: readonly string[] }) {
  const { doe, bezig, fout } = useActie('uren')
  function download() {
    const url = URL.createObjectURL(new Blob(['\ufeff', csv], { type: 'text/csv;charset=utf-8' }))
    const a = document.createElement('a')
    a.href = url
    a.download = bestand
    a.click()
    URL.revokeObjectURL(url)
  }
  return (
    <span className="pa-mens-acties">
      <button type="button" className="ptd-knop ptd-knop--klein" onClick={download}>Exporteren (Excel)</button>
      <button type="button" className="ptd-knop ptd-knop--klein" disabled={bezig || ids.length === 0}
        onClick={() => { if (window.confirm(`${ids.length} goedgekeurde diensten als verwerkt markeren?`)) void doe('verwerkt', { ids }) }}>
        Markeer als verwerkt
      </button>
      {fout ? <span className="ptd-fout" role="alert">{fout}</span> : null}
    </span>
  )
}
