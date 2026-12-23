'use client'

import { useEffect, useRef, useState } from 'react'
import { euro, leesBedrag } from '@/lib/lifeos/pt-financials/geld'
import { leesUren } from '@/lib/lifeos/pt-financials/uren'
import { finPost } from './api-post'

// Stap 1 van Kwartaal invoeren: per PT'er de uren binnen en buiten de vaste
// werktijden. Elke wijziging wordt meteen opgeslagen (na een korte pauze in
// het typen en bij het verlaten van het veld), dus vernieuwen of wegklikken
// verliest niets. De vestiging staat al ingevuld; loon en bonus komen uit
// Instellingen (Loon per PT'er).

export interface UrenRijWeergave {
  persoonId: string
  naam: string
  vestigingId: string
  vestigingUitKlanten: boolean
  binnen: string
  buiten: string
  uurloon: string
  bonus: string
  opgeslagen: string | null
}

interface Props {
  code: string
  instellingen: string
  kwartaal: string
  rijen: readonly UrenRijWeergave[]
  vestigingen: readonly { id: string; naam: string }[]
  dicht: boolean
}

type Stand = { soort: 'rust' } | { soort: 'bezig' } | { soort: 'ok'; op: string } | { soort: 'fout'; tekst: string }

const tijd = (iso: string) => new Date(iso).toLocaleTimeString('nl-NL', { hour: '2-digit', minute: '2-digit' })

function kosten(r: UrenRijWeergave): number | null {
  const b = leesUren(r.binnen)
  const u = leesUren(r.buiten)
  const bonus = leesBedrag(r.bonus)
  const loon = r.uurloon.trim() ? leesBedrag(r.uurloon) : 0
  if (b === null || u === null || bonus === null || loon === null) return null
  return Math.round((bonus * (b + u)) / 60 + (loon * u) / 60)
}

function Rij({ code, instellingen, kwartaal, begin, vestigingen, dicht }: { code: string; instellingen: string; kwartaal: string; begin: UrenRijWeergave; vestigingen: Props['vestigingen']; dicht: boolean }) {
  const [r, setR] = useState(begin)
  const [stand, setStand] = useState<Stand>(begin.opgeslagen ? { soort: 'ok', op: begin.opgeslagen } : { soort: 'rust' })
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const laatst = useRef(JSON.stringify(begin))
  const huidig = useRef(r)
  useEffect(() => {
    huidig.current = r
  }, [r])

  async function bewaar() {
    if (timer.current) clearTimeout(timer.current)
    timer.current = null
    const nu = huidig.current
    const sleutel = JSON.stringify(nu)
    if (sleutel === laatst.current) return
    if (leesUren(nu.binnen) === null || leesUren(nu.buiten) === null) {
      setStand({ soort: 'fout', tekst: 'Uren als getal, bijv. 130 of 130,5' })
      return
    }
    setStand({ soort: 'bezig' })
    const f = await finPost(`/api/pt/${encodeURIComponent(code)}/financials/kwartaal`, { kwartaal, persoonId: nu.persoonId, vestigingId: nu.vestigingId || null, binnen: nu.binnen, buiten: nu.buiten })
    if (f) setStand({ soort: 'fout', tekst: f })
    else {
      laatst.current = sleutel
      setStand({ soort: 'ok', op: new Date().toISOString() })
    }
  }

  function zet<K extends keyof UrenRijWeergave>(k: K, w: UrenRijWeergave[K]) {
    setR((x) => ({ ...x, [k]: w }))
    setStand({ soort: 'rust' })
    if (timer.current) clearTimeout(timer.current)
    timer.current = setTimeout(() => void bewaar(), 800)
  }

  // Nog niet verstuurde wijziging bij wegklikken of sluiten van de pagina meteen versturen.
  useEffect(() => {
    const weg = () => {
      if (!timer.current) return
      const nu = huidig.current
      navigator.sendBeacon?.(`/api/pt/${encodeURIComponent(code)}/financials/kwartaal`, new Blob([JSON.stringify({ kwartaal, persoonId: nu.persoonId, vestigingId: nu.vestigingId || null, binnen: nu.binnen, buiten: nu.buiten })], { type: 'application/json' }))
    }
    window.addEventListener('pagehide', weg)
    return () => window.removeEventListener('pagehide', weg)
  }, [code, kwartaal])

  const k = kosten(r)
  const veld = (k2: 'binnen' | 'buiten', label: string) => (
    <input inputMode="decimal" aria-label={`${label} ${r.naam}`} value={r[k2]} disabled={dicht} onChange={(e) => zet(k2, e.target.value)} onBlur={() => void bewaar()} />
  )
  return (
    <tr>
      <th scope="row">{r.naam}</th>
      <td>
        <select aria-label={`Vestiging ${r.naam}`} value={r.vestigingId} disabled={dicht} onChange={(e) => zet('vestigingId', e.target.value)} onBlur={() => void bewaar()}>
          <option value="">Kies…</option>
          {vestigingen.map((v) => <option key={v.id} value={v.id}>{v.naam}</option>)}
        </select>
      </td>
      <td>{veld('binnen', 'Uren binnen')}</td>
      <td>{veld('buiten', 'Uren buiten')}</td>
      <td data-getal="">
        {r.uurloon.trim() || (leesUren(r.buiten) ?? 0) === 0 ? (k === null ? '–' : euro(k)) : <a className="ptd-link" href={instellingen}>Loon instellen</a>}
      </td>
      <td aria-live="polite" className="finx-meta">
        {stand.soort === 'bezig' ? 'Opslaan…' : stand.soort === 'ok' ? `Opgeslagen ${tijd(stand.op)}` : stand.soort === 'fout' ? <span className="ptd-fout">{stand.tekst}</span> : ''}
      </td>
    </tr>
  )
}

export function KwartaalUren({ code, instellingen, kwartaal, rijen, vestigingen, dicht }: Props) {
  return (
    <div className="ptd-scroll">
      <table className="ptd-tabel finx-tabel finx-invoer">
        <caption className="sr-only">Uren per PT-medewerker</caption>
        <thead>
          <tr>
            <th scope="col">PT&apos;er</th><th scope="col">Vestiging</th><th scope="col">Uren binnen</th><th scope="col">Uren buiten</th>
            <th scope="col" data-getal="">Kosten</th><th scope="col"><span className="sr-only">Opslaan</span></th>
          </tr>
        </thead>
        <tbody>
          {rijen.map((r) => <Rij key={`${kwartaal}-${r.persoonId}`} code={code} instellingen={instellingen} kwartaal={kwartaal} begin={r} vestigingen={vestigingen} dicht={dicht} />)}
        </tbody>
      </table>
    </div>
  )
}
