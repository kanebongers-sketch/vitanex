'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'

// Tarieven en vestigingen van een PT-medewerker. Een nieuw tarief geldt vanaf
// een datum; eerdere maanden houden het oude tarief (en afgesloten maanden zijn op slot).

export interface TariefView {
  geldigVanaf: string
  uurloon: number | null
  bonusPerUur: number
  lastenBp: number
  extraPerMaand: number
}

interface Props {
  code: string
  persoonId: string
  naam: string
  tarieven: readonly TariefView[]
  vestigingen: readonly { id: string; naam: string }[]
  gekozen: readonly string[]
  vandaag: string
}

const EURO = new Intl.NumberFormat('nl-NL', { style: 'currency', currency: 'EUR' })
const naarCent = (t: string) => (t.trim() === '' ? null : Math.round(Number(t.replace(',', '.')) * 100))
const naarTekst = (c: number | null) => (c === null ? '' : String(c / 100).replace('.', ','))

export function MedewerkerBeheer({ code, persoonId, naam, tarieven, vestigingen, gekozen, vandaag }: Props) {
  const router = useRouter()
  const huidig = [...tarieven].filter((t) => t.geldigVanaf <= vandaag).pop() ?? null
  const [vanaf, setVanaf] = useState(`${vandaag.slice(0, 7)}-01`)
  const [uurloon, setUurloon] = useState(naarTekst(huidig?.uurloon ?? null))
  const [bonus, setBonus] = useState(naarTekst(huidig?.bonusPerUur ?? 1000))
  const [lasten, setLasten] = useState(huidig ? String(huidig.lastenBp / 100).replace('.', ',') : '0')
  const [extra, setExtra] = useState(naarTekst(huidig?.extraPerMaand ?? 0))
  const [ves, setVes] = useState<string[]>([...gekozen])
  const [bezig, setBezig] = useState(false)
  const [fout, setFout] = useState<string | null>(null)
  const [klaar, setKlaar] = useState<string | null>(null)

  async function stuur(body: Record<string, unknown>, gelukt: string) {
    setBezig(true)
    setFout(null)
    setKlaar(null)
    const res = await fetch(`/api/pt/${encodeURIComponent(code)}/financials/medewerkers`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ persoonId, ...body }) }).catch(() => null)
    setBezig(false)
    if (!res?.ok) {
      const j: unknown = res ? await res.json().catch(() => null) : null
      const f = typeof j === 'object' && j !== null ? (j as { fout?: unknown }).fout : null
      return setFout(typeof f === 'string' ? f : 'Opslaan is niet gelukt.')
    }
    setKlaar(gelukt)
    router.refresh()
  }

  function tariefOpslaan() {
    const l = Number(lasten.replace(',', '.'))
    const bonusCent = naarCent(bonus)
    if (bonusCent === null || Number.isNaN(bonusCent)) return setFout('Vul de bonus per PT-uur in.')
    if (Number.isNaN(l)) return setFout('Vul de werkgeverslasten in als percentage.')
    void stuur({ actie: 'tarief', tarief: { geldigVanaf: vanaf, uurloon: naarCent(uurloon), bonusPerUur: bonusCent, lastenBp: Math.round(l * 100), extraPerMaand: naarCent(extra) ?? 0 } }, `Tarief vanaf ${vanaf} opgeslagen.`)
  }

  return (
    <div className="finx-beheer">
      <div className="finx-kolommen">
        <label className="finx-veld"><span>Geldt vanaf</span><input type="date" value={vanaf} onChange={(e) => setVanaf(e.target.value)} /></label>
        <label className="finx-veld"><span>Uurloon (€, leeg = onbekend)</span><input inputMode="decimal" value={uurloon} onChange={(e) => setUurloon(e.target.value)} placeholder="bijv. 18,50" /></label>
        <label className="finx-veld"><span>Bonus per PT-uur (€)</span><input inputMode="decimal" value={bonus} onChange={(e) => setBonus(e.target.value)} /></label>
        <label className="finx-veld"><span>Werkgeverslasten (%)</span><input inputMode="decimal" value={lasten} onChange={(e) => setLasten(e.target.value)} /></label>
        <label className="finx-veld"><span>Overige kosten per maand (€)</span><input inputMode="decimal" value={extra} onChange={(e) => setExtra(e.target.value)} /></label>
      </div>
      <div className="ptd-acties">
        <button type="button" className="ptd-knop ptd-knop--primair" disabled={bezig} onClick={tariefOpslaan}>Tarief opslaan</button>
      </div>
      <p className="ptd-hint">Binnen vaste werktijden telt alleen de bonus. Buiten vaste werktijden telt het uurloon er ook bij. Werkgeverslasten komen boven op loon en bonus.</p>

      {tarieven.length > 0 ? (
        <div className="ptd-scroll">
          <table className="ptd-tabel finx-tabel">
            <caption className="finx-caption">Tarieven van {naam}</caption>
            <thead><tr><th>Vanaf</th><th>Uurloon</th><th>Bonus/uur</th><th>Lasten</th><th>Overig/maand</th><th></th></tr></thead>
            <tbody>
              {[...tarieven].reverse().map((t) => (
                <tr key={t.geldigVanaf}>
                  <td>{t.geldigVanaf}</td>
                  <td>{t.uurloon === null ? '–' : EURO.format(t.uurloon / 100)}</td>
                  <td>{EURO.format(t.bonusPerUur / 100)}</td>
                  <td>{(t.lastenBp / 100).toLocaleString('nl-NL')}%</td>
                  <td>{EURO.format(t.extraPerMaand / 100)}</td>
                  <td>
                    <button type="button" className="ptd-knop ptd-knop--klein" disabled={bezig} onClick={() => window.confirm(`Tarief vanaf ${t.geldigVanaf} verwijderen?`) && void stuur({ actie: 'tarief_weg', geldigVanaf: t.geldigVanaf }, 'Tarief verwijderd.')}>Verwijderen</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <p className="ptd-leeg">Nog geen tarief: voor deze medewerker worden nog geen personeelskosten gerekend.</p>
      )}

      <fieldset className="finx-vestigingkeuze">
        <legend>Vestigingen</legend>
        {vestigingen.map((v) => (
          <label key={v.id}>
            <input type="checkbox" checked={ves.includes(v.id)} onChange={(e) => setVes((x) => (e.target.checked ? [...x, v.id] : x.filter((y) => y !== v.id)))} /> {v.naam}
          </label>
        ))}
      </fieldset>
      <div className="ptd-acties">
        <button type="button" className="ptd-knop" disabled={bezig} onClick={() => void stuur({ actie: 'vestigingen', vestigingen: ves }, 'Vestigingen opgeslagen.')}>Vestigingen opslaan</button>
      </div>
      {fout ? <p className="ptd-fout" role="alert">{fout}</p> : null}
      {klaar ? <p className="finx-goed" role="status">{klaar}</p> : null}
    </div>
  )
}
