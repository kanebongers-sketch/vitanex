'use client'

import { useState, type FormEvent } from 'react'
import { inStukken } from '@/lib/personeel/uren'
import { BevestigKnop } from '../BevestigKnop'
import { useActie } from '../useActie'

// Uren doorgeven per dienst (trainer), namens iemand invoeren, corrigeren,
// terugsturen en goedkeuren (leiding), exporteren en als verwerkt markeren
// (regiomanager).

/** Hoeveel diensten per verzoek; een langere lijst gaat in stukken. */
const PER_VERZOEK = 200

interface Dienst {
  id: string
  begin: string
  eind: string
  pauzeMin: number
  opmerking: string | null
}

export function UrenRegel({ d, knop = 'Doorgeven' }: { d: Dienst; knop?: string }) {
  const { doe, bezig, fout } = useActie('uren')
  const [klaar, setKlaar] = useState(false)
  async function opslaan(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    setKlaar(false)
    const f = new FormData(e.currentTarget)
    setKlaar((await doe('doorgeven', { id: d.id, begin: f.get('begin'), eind: f.get('eind'), pauzeMin: f.get('pauze'), opmerking: f.get('opmerking') })) !== null)
  }
  return (
    <form className="pa-uren-form" onSubmit={(e) => void opslaan(e)}>
      <label className="ptd-veld"><span>Begin</span><input className="ptd-invoer" type="time" name="begin" required defaultValue={d.begin} /></label>
      <label className="ptd-veld"><span>Eind</span><input className="ptd-invoer" type="time" name="eind" required defaultValue={d.eind} /></label>
      <label className="ptd-veld"><span>Pauze (min)</span><input className="ptd-invoer" type="number" name="pauze" min={0} max={240} step={5} defaultValue={d.pauzeMin} inputMode="numeric" /></label>
      <label className="ptd-veld pa-uren-opm"><span>Opmerking</span><input className="ptd-invoer" name="opmerking" maxLength={300} defaultValue={d.opmerking ?? ''} autoComplete="off" /></label>
      <button type="submit" className="ptd-knop ptd-knop--klein ptd-knop--primair" disabled={bezig}>{knop}</button>
      {klaar ? <span className="pa-status-af" role="status">Opgeslagen</span> : null}
      {fout ? <span className="ptd-fout" role="alert">{fout}</span> : null}
    </form>
  )
}

/** Stuurt een lijst in stukken; stopt bij de eerste fout (die staat dan in `fout`). */
function useInStukken(actie: 'goedkeuren' | 'verwerkt') {
  const { doe, bezig, fout } = useActie('uren')
  const [klaar, setKlaar] = useState<string | null>(null)
  async function stuur(ids: readonly string[]) {
    setKlaar(null)
    let gelukt = 0
    for (const stuk of inStukken(ids, PER_VERZOEK)) {
      const a = await doe(actie, { ids: stuk })
      if (!a) break
      gelukt += typeof a.aantal === 'number' ? a.aantal : 0
    }
    if (ids.length > 1) setKlaar(`${gelukt} van ${ids.length} diensten ${actie === 'verwerkt' ? 'verwerkt' : 'goedgekeurd'}.`)
  }
  return { stuur, bezig, fout, klaar }
}

export function GoedkeurKnop({ ids, label }: { ids: readonly string[]; label: string }) {
  const { stuur, bezig, fout, klaar } = useInStukken('goedkeuren')
  const klasse = 'ptd-knop ptd-knop--klein ptd-knop--primair'
  return (
    <span className="pa-mens-acties">
      {ids.length > 1
        ? <BevestigKnop label={label} className={klasse} vraag={`${ids.length} diensten in een keer goedkeuren?`} bevestig="Goedkeuren" bezig={bezig} onBevestig={() => stuur(ids)} />
        : ids.length === 1 ? <button type="button" className={klasse} disabled={bezig} onClick={() => void stuur(ids)}>{label}</button> : null}
      {klaar ? <span className="ptd-hint" role="status">{klaar}</span> : null}
      {fout ? <span className="ptd-fout" role="alert">{fout}</span> : null}
    </span>
  )
}

export function TerugstuurFormulier({ id }: { id: string }) {
  const { doe, bezig, fout } = useActie('uren')
  return (
    <form className="pa-terug-form" onSubmit={(e) => { e.preventDefault(); void doe('terugsturen', { id, reden: new FormData(e.currentTarget).get('reden') }) }}>
      <label className="ptd-veld"><span>Wat klopt er niet?</span><input className="ptd-invoer" name="reden" required maxLength={300} autoComplete="off" placeholder="Bijvoorbeeld: pauze vergeten" /></label>
      <span className="pa-mens-acties pa-links"><button type="submit" className="ptd-knop ptd-knop--klein" disabled={bezig}>Terugsturen</button></span>
      {fout ? <span className="ptd-fout" role="alert">{fout}</span> : null}
    </form>
  )
}

export function TerugKnop({ id, label }: { id: string; label: string }) {
  const { doe, bezig, fout } = useActie('uren')
  return (
    <span className="pa-mens-acties">
      <button type="button" className="ptd-tekstknop" disabled={bezig} onClick={() => void doe('terug', { id })}>{label}</button>
      {fout ? <span className="ptd-fout" role="alert">{fout}</span> : null}
    </span>
  )
}

export function ExportKnoppen({ csv, bestand, ids }: { csv: string; bestand: string; ids: readonly string[] }) {
  const { stuur, bezig, fout, klaar } = useInStukken('verwerkt')
  function download() {
    const url = URL.createObjectURL(new Blob(['\ufeff', csv], { type: 'text/csv;charset=utf-8' }))
    const a = document.createElement('a')
    a.href = url
    a.download = bestand
    a.click()
    URL.revokeObjectURL(url)
  }
  return (
    <span className="pa-mens-acties pa-links">
      <button type="button" className="ptd-knop ptd-knop--klein" onClick={download}>Exporteren (Excel)</button>
      {ids.length > 0 ? (
        <BevestigKnop label={`Markeer als verwerkt (${ids.length})`} className="ptd-knop ptd-knop--klein" bevestig="Verwerkt" bezig={bezig} onBevestig={() => stuur(ids)}
          vraag={`${ids.length} goedgekeurde ${ids.length === 1 ? 'dienst' : 'diensten'} als verwerkt markeren? Exporteer eerst.`} />
      ) : null}
      {klaar ? <span className="ptd-hint" role="status">{klaar}</span> : null}
      {fout ? <span className="ptd-fout" role="alert">{fout}</span> : null}
    </span>
  )
}
