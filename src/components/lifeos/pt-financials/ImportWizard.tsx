'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { Upload } from 'lucide-react'
import { VELD_LABEL, VELDEN, type Kolommen } from '@/lib/lifeos/pt-financials/sportivity'

// Sportivity-export importeren in vier stappen: kiezen, voorbeeld bekijken,
// kolommen controleren, bevestigen. Er wordt pas iets opgeslagen bij Bevestigen.

interface RegelView {
  regel: number
  klantNaam: string
  abonnement: string | null
  vestigingTekst: string | null
  vestigingId: string | null
  datum: string | null
  bedragIncl: number | null
  status: string | null
  reden: string | null
  staat: 'nieuw' | 'bestaat' | 'niet' | 'afgesloten'
}

interface AnalyseView {
  alGeimporteerd: { op: string; door: string } | null
  koppen: string[]
  kolommen: Kolommen
  regels: RegelView[]
  totaal: { regels: number; nieuw: number; bestaat: number; niet: number; afgesloten: number; omzetNieuw: number }
  waarschuwing?: string
}

const EURO = new Intl.NumberFormat('nl-NL', { style: 'currency', currency: 'EUR' })
const STAAT: Record<RegelView['staat'], string> = { nieuw: 'Nieuw', bestaat: 'Bestaat al', niet: 'Telt niet', afgesloten: 'Periode afgesloten' }

export function ImportWizard({ code, vestigingen }: { code: string; vestigingen: Record<string, string> }) {
  const router = useRouter()
  const [bestand, setBestand] = useState<File | null>(null)
  const [analyse, setAnalyse] = useState<AnalyseView | null>(null)
  const [kolommen, setKolommen] = useState<Kolommen | null>(null)
  const [datum, setDatum] = useState('')
  const [bezig, setBezig] = useState(false)
  const [fout, setFout] = useState<string | null>(null)
  const [klaar, setKlaar] = useState<string | null>(null)
  const [filter, setFilter] = useState<RegelView['staat'] | 'alles'>('alles')

  async function stuur(bevestig: boolean, k: Kolommen | null = kolommen) {
    if (!bestand) return
    setBezig(true)
    setFout(null)
    const form = new FormData()
    form.set('bestand', bestand)
    if (k) form.set('kolommen', JSON.stringify(k))
    if (datum) form.set('datum', datum)
    form.set('bevestig', bevestig ? '1' : '0')
    const res = await fetch(`/api/pt/${encodeURIComponent(code)}/financials/import`, { method: 'POST', body: form }).catch(() => null)
    setBezig(false)
    const json: unknown = res ? await res.json().catch(() => null) : null
    if (!res || !res.ok) {
      const f = typeof json === 'object' && json !== null ? (json as { fout?: unknown }).fout : null
      return setFout(typeof f === 'string' ? f : 'Er ging iets mis. Probeer het opnieuw.')
    }
    if (bevestig) {
      const u = json as { nieuw: number; dubbel: number; gekoppeld: number }
      setKlaar(`${u.nieuw} nieuwe incasso's opgeslagen, ${u.dubbel} bestonden al en zijn overgeslagen. ${u.gekoppeld} klanten automatisch aan een PT'er gekoppeld.`)
      setAnalyse(null)
      setBestand(null)
      router.refresh()
      return
    }
    const a = json as AnalyseView
    setAnalyse(a)
    setKolommen(a.kolommen)
  }

  function zetKolom(veld: keyof Kolommen, waarde: string) {
    const k = { ...(kolommen as Kolommen), [veld]: waarde === '' ? null : Number(waarde) }
    setKolommen(k)
    void stuur(false, k)
  }

  const zichtbaar = analyse ? analyse.regels.filter((r) => filter === 'alles' || r.staat === filter) : []

  return (
    <section className="ptd-sectie" aria-labelledby="imp-kop">
      <div className="ptd-sectiekop">
        <h2 id="imp-kop">Sportivity-export importeren</h2>
        <span>.xlsx of .csv, tot 10 MB</span>
      </div>
      {klaar ? <p className="finx-goed" role="status">{klaar}</p> : null}
      <div className="finx-upload">
        <label className="ptd-knop">
          <Upload size={15} aria-hidden /> {bestand ? bestand.name : 'Kies een bestand'}
          <input
            type="file"
            accept=".xlsx,.csv,.txt,.xls,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
            className="sr-only"
            onChange={(e) => {
              setBestand(e.target.files?.[0] ?? null)
              setAnalyse(null)
              setKlaar(null)
              setFout(null)
            }}
          />
        </label>
        <label className="finx-veld">
          <span>Incassodatum als het bestand er geen heeft</span>
          <input type="date" value={datum} onChange={(e) => setDatum(e.target.value)} />
        </label>
        <button type="button" className="ptd-knop ptd-knop--primair" disabled={!bestand || bezig} onClick={() => void stuur(false, null)}>
          {bezig && !analyse ? 'Bezig met lezen' : 'Voorbeeld bekijken'}
        </button>
      </div>
      {fout ? <p className="ptd-fout" role="alert">{fout}</p> : null}

      {analyse && kolommen ? (
        <>
          {analyse.alGeimporteerd ? (
            <p className="ptd-fout" role="alert">Dit bestand is al geïmporteerd op {new Date(analyse.alGeimporteerd.op).toLocaleDateString('nl-NL')} door {analyse.alGeimporteerd.door}. Bevestigen kan niet.</p>
          ) : null}
          {analyse.waarschuwing ? <p className="ptd-fout" role="alert">{analyse.waarschuwing}</p> : null}
          <h3 className="finx-sub">Kolommen controleren</h3>
          <div className="finx-kolommen">
            {VELDEN.map((v) => (
              <label key={v} className="finx-veld">
                <span>{VELD_LABEL[v]}</span>
                <select value={kolommen[v] ?? ''} onChange={(e) => zetKolom(v, e.target.value)} disabled={bezig}>
                  <option value="">Niet in dit bestand</option>
                  {analyse.koppen.map((k, i) => <option key={i} value={i}>{k || `Kolom ${i + 1}`}</option>)}
                </select>
              </label>
            ))}
          </div>
          <p className="ptd-hint">Alleen regels met een geïncasseerd bedrag tellen als omzet. Staat er een statuskolom, dan tellen alleen statussen als &quot;betaald&quot; of &quot;geïncasseerd&quot;; gepauzeerd, opgezegd, open of mislukt telt niet.</p>

          <dl className="finx-rij3 finx-samenvatting">
            <div><dt>Nieuw</dt><dd>{analyse.totaal.nieuw}</dd></div>
            <div><dt>Bestaat al</dt><dd>{analyse.totaal.bestaat}</dd></div>
            <div><dt>Telt niet</dt><dd>{analyse.totaal.niet + analyse.totaal.afgesloten}</dd></div>
            <div><dt>Nieuwe omzet (incl. btw)</dt><dd>{EURO.format(analyse.totaal.omzetNieuw / 100)}</dd></div>
          </dl>

          <div className="finx-filterchips" role="group" aria-label="Regels tonen">
            {(['alles', 'nieuw', 'bestaat', 'niet', 'afgesloten'] as const).map((s) => (
              <button key={s} type="button" aria-pressed={filter === s} onClick={() => setFilter(s)}>{s === 'alles' ? 'Alles' : STAAT[s]}</button>
            ))}
          </div>
          <div className="ptd-scroll">
            <table className="ptd-tabel finx-tabel">
              <thead>
                <tr><th>Regel</th><th>Klant</th><th>Abonnement</th><th>Vestiging</th><th>Datum</th><th>Bedrag</th><th>Status</th><th>Resultaat</th></tr>
              </thead>
              <tbody>
                {zichtbaar.slice(0, 300).map((r) => (
                  <tr key={r.regel}>
                    <td>{r.regel}</td>
                    <td>{r.klantNaam}</td>
                    <td>{r.abonnement ?? '–'}</td>
                    <td>{r.vestigingId ? vestigingen[r.vestigingId] : <span className="finx-neg">{r.vestigingTekst ?? 'onbekend'}</span>}</td>
                    <td>{r.datum ?? '–'}</td>
                    <td>{r.bedragIncl === null ? '–' : EURO.format(r.bedragIncl / 100)}</td>
                    <td>{r.status ?? '–'}</td>
                    <td><span className={`ptd-badge${r.staat === 'nieuw' ? ' ptd-badge--accent' : r.staat === 'niet' ? ' ptd-badge--let-op' : ''}`}>{STAAT[r.staat]}</span>{r.reden ? <span className="finx-meta"> {r.reden}</span> : null}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {zichtbaar.length > 300 ? <p className="ptd-hint">De eerste 300 van {zichtbaar.length} regels staan hierboven.</p> : null}
          <div className="ptd-acties">
            <button type="button" className="ptd-knop ptd-knop--primair" disabled={bezig || !!analyse.alGeimporteerd || !!analyse.waarschuwing || analyse.totaal.nieuw === 0} onClick={() => void stuur(true)}>
              {bezig ? 'Bezig met opslaan' : `Bevestig: ${analyse.totaal.nieuw} nieuwe incasso's opslaan`}
            </button>
            <button type="button" className="ptd-knop" disabled={bezig} onClick={() => setAnalyse(null)}>Annuleren</button>
          </div>
        </>
      ) : null}
    </section>
  )
}
