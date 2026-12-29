'use client'

import { useRouter, useSearchParams, usePathname } from 'next/navigation'
import { useTransition } from 'react'

// De filters van PT Financials. Alles staat in de adresbalk, zodat de server
// rekent en een export precies hetzelfde laat zien als het scherm.

interface Optie {
  id: string
  naam: string
}

interface Props {
  vestigingen: readonly Optie[]
  pts: readonly Optie[]
  categorieen: readonly Optie[]
  jaar: number
  toon?: { pt?: boolean; categorie?: boolean; winst?: boolean }
}

// Dezelfde dag als de server (Nederlandse tijd), anders staat in het eerste uur
// van een maand de verkeerde maand voorgekozen.
const DAG_NL = new Intl.DateTimeFormat('en-CA', { year: 'numeric', month: '2-digit', day: '2-digit', timeZone: 'Europe/Amsterdam' })

const MAANDEN = ['jan', 'feb', 'mrt', 'apr', 'mei', 'jun', 'jul', 'aug', 'sep', 'okt', 'nov', 'dec']

export function FilterBalk({ vestigingen, pts, categorieen, jaar, toon = { pt: true, categorie: true, winst: true } }: Props) {
  const router = useRouter()
  const pad = usePathname()
  const zoek = useSearchParams()
  const [bezig, start] = useTransition()
  const soort = zoek.get('periode') ?? 'maand'
  const [nuJaar, nuMaand] = DAG_NL.format(new Date()).split('-').map(Number)
  const jaren = Array.from({ length: nuJaar - 2024 + 1 }, (_, i) => nuJaar - i)

  function zet(paren: Record<string, string | null>) {
    const q = new URLSearchParams(zoek.toString())
    for (const [k, v] of Object.entries(paren)) {
      if (v === null || v === '') q.delete(k)
      else q.set(k, v)
    }
    start(() => router.push(`${pad}?${q.toString()}`, { scroll: false }))
  }

  return (
    <form className="finx-filters" aria-busy={bezig} onSubmit={(e) => e.preventDefault()}>
      <label>
        <span>Periode</span>
        <select value={soort} onChange={(e) => zet({ periode: e.target.value, van: null, tot: null })}>
          <option value="maand">Maand</option>
          <option value="kwartaal">Kwartaal</option>
          <option value="jaar">Jaar</option>
          <option value="eigen">Eigen periode</option>
        </select>
      </label>
      {soort !== 'eigen' ? (
        <label>
          <span>Jaar</span>
          <select value={zoek.get('jaar') ?? String(jaar)} onChange={(e) => zet({ jaar: e.target.value })}>
            {jaren.map((j) => <option key={j} value={j}>{j}</option>)}
          </select>
        </label>
      ) : null}
      {soort === 'maand' ? (
        <label>
          <span>Maand</span>
          <select value={zoek.get('maand') ?? String(nuMaand)} onChange={(e) => zet({ maand: e.target.value })}>
            {MAANDEN.map((m, i) => <option key={m} value={i + 1}>{m}</option>)}
          </select>
        </label>
      ) : null}
      {soort === 'kwartaal' ? (
        <label>
          <span>Kwartaal</span>
          <select value={zoek.get('kwartaal') ?? String(Math.floor((nuMaand - 1) / 3) + 1)} onChange={(e) => zet({ kwartaal: e.target.value })}>
            {[1, 2, 3, 4].map((k) => <option key={k} value={k}>Q{k}</option>)}
          </select>
        </label>
      ) : null}
      {soort === 'eigen' ? (
        <>
          <label>
            <span>Van</span>
            <input type="date" defaultValue={zoek.get('van') ?? ''} onChange={(e) => e.target.value && zet({ van: e.target.value })} />
          </label>
          <label>
            <span>Tot en met</span>
            <input type="date" defaultValue={zoek.get('tot') ?? ''} onChange={(e) => e.target.value && zet({ tot: e.target.value })} />
          </label>
        </>
      ) : null}
      <label>
        <span>Vestiging</span>
        <select value={zoek.get('vestiging') ?? ''} onChange={(e) => zet({ vestiging: e.target.value })}>
          <option value="">Alle vestigingen</option>
          {vestigingen.map((v) => <option key={v.id} value={v.id}>{v.naam}</option>)}
        </select>
      </label>
      {toon.pt ? (
        <label>
          <span>PT-medewerker</span>
          <select value={zoek.get('pt') ?? ''} onChange={(e) => zet({ pt: e.target.value })}>
            <option value="">Iedereen</option>
            {pts.map((p) => <option key={p.id} value={p.id}>{p.naam}</option>)}
          </select>
        </label>
      ) : null}
      {toon.categorie ? (
        <label>
          <span>Kostencategorie</span>
          <select value={zoek.get('categorie') ?? ''} onChange={(e) => zet({ categorie: e.target.value })}>
            <option value="">Alle categorieën</option>
            {categorieen.map((c) => <option key={c.id} value={c.id}>{c.naam}</option>)}
          </select>
        </label>
      ) : null}
      <label>
        <span>Btw</span>
        <select value={zoek.get('btw') ?? 'excl'} onChange={(e) => zet({ btw: e.target.value === 'incl' ? 'incl' : null })}>
          <option value="excl">Exclusief btw</option>
          <option value="incl">Inclusief btw</option>
        </select>
      </label>
      {toon.winst ? (
        <label>
          <span>Winst</span>
          <select value={zoek.get('winst') ?? 'netto'} onChange={(e) => zet({ winst: e.target.value === 'netto' ? null : e.target.value })}>
            <option value="netto">Nettowinst</option>
            <option value="operationeel">Operationeel</option>
            <option value="bruto">Brutowinst</option>
          </select>
        </label>
      ) : null}
    </form>
  )
}
