'use client'

import { useMemo, useState } from 'react'
import { useRouter } from 'next/navigation'
import { Send } from 'lucide-react'
import { dagKort } from '@/lib/lifeos/pt-dashboard/datum'
import { dienstTotalen, urenTekst, type Dienst, type UrenAfspraak } from '@/lib/lifeos/pt-uren/uren'
import { ptApi } from '@/components/lifeos/pt-dashboard/api'
import { Tegel } from '@/components/lifeos/pt-dashboard/Tegel'
import { Foutmelding } from '@/components/lifeos/os/Foutmelding'

// Uren doorgeven (opdracht Kane 26-12-2026), zoals het urenoverzicht uit zijn mail:
// per PT-afspraak uit de agenda Datum, Tijd, Naam klant en Binnen of buiten dienst,
// met de totalen. Elke keuze staat meteen vast; doorgeven kan vanaf een week voor de
// deadline (standaard de 16e) als elke afspraak een keuze heeft. De server telt bij het doorgeven zelf opnieuw.

interface Props {
  code: string
  periode: string
  afspraken: readonly UrenAfspraak[]
  ptMinuten: number
  beginKeuzes: Record<string, Dienst>
  magDoorgeven: boolean
  deadlineTekst: string
  teLaat: boolean
  alDoorgegeven: boolean
}

export function UrenDoorgeven({ code, periode, afspraken, ptMinuten, beginKeuzes, magDoorgeven, deadlineTekst, teLaat, alDoorgegeven }: Props) {
  const router = useRouter()
  const [keuzes, setKeuzes] = useState<Record<string, Dienst>>(beginKeuzes)
  const [fout, setFout] = useState<string | null>(null)
  const [bezig, setBezig] = useState(false)
  const t = useMemo(() => dienstTotalen({ afspraken: [...afspraken] }, new Map(Object.entries(keuzes))), [afspraken, keuzes])
  const open = afspraken.filter((a) => !keuzes[a.id]).map((a) => a.id)

  async function kies(ids: readonly string[], dienst: Dienst) {
    if (ids.length === 0) return
    setFout(null)
    const vorige = keuzes
    setKeuzes({ ...keuzes, ...Object.fromEntries(ids.map((id) => [id, dienst])) })
    const uit = await ptApi(code, 'uren/dienst', 'POST', { periode, ids, dienst }, () => true)
    if (!uit.ok) {
      setKeuzes(vorige)
      setFout(uit.fout)
    }
  }

  async function geefDoor() {
    setBezig(true)
    setFout(null)
    const uit = await ptApi(code, 'uren/bevestig', 'POST', { periode }, () => true)
    setBezig(false)
    if (!uit.ok) return setFout(uit.fout)
    router.push(`/${code}/uren?periode=${periode}`)
    router.refresh()
  }

  return (
    <>
      <div className="ptd-tegels">
        <Tegel getal={urenTekst(ptMinuten)} label="Agenda telt" uitleg={`${afspraken.length} PT-${afspraken.length === 1 ? 'afspraak' : 'afspraken'}`} accent />
        <Tegel getal={urenTekst(t.binnenMinuten)} label="Binnen dienst" />
        <Tegel getal={urenTekst(t.buitenMinuten)} label="Buiten dienst" />
        <Tegel getal={String(t.openAantal)} label="Nog kiezen" uitleg={t.openAantal > 0 ? urenTekst(t.openMinuten) : 'alles gekozen'} />
      </div>

      {open.length > 0 ? (
        <div className="ptd-rij-acties uren-snel" role="group" aria-label="Alle open afspraken in een keer">
          <span className="ptd-zacht">{open.length === afspraken.length ? 'Alles' : `De ${open.length} open`}:</span>
          <button type="button" className="ptd-chip" onClick={() => void kies(open, 'binnen')}>Binnen dienst</button>
          <button type="button" className="ptd-chip" onClick={() => void kies(open, 'buiten')}>Buiten dienst</button>
        </div>
      ) : null}

      {afspraken.length === 0 ? (
        <p className="ptd-leeg">Geen PT-afspraken in de agenda in deze periode.</p>
      ) : (
        <div className="ptd-scroll">
          <table className="ptd-tabel uren-doorgeven">
            <thead>
              <tr><th scope="col">Datum</th><th scope="col">Tijd</th><th scope="col">Naam klant</th><th scope="col">Duur</th><th scope="col">Binnen of buiten dienst</th></tr>
            </thead>
            <tbody>
              {afspraken.map((a) => (
                <tr key={a.id}>
                  <th scope="row">{dagKort(a.datum)}</th>
                  <td>{a.van}-{a.tot}</td>
                  <td>{a.klant}</td>
                  <td>{urenTekst(a.minuten)}</td>
                  <td>
                    <div className="uren-keuze" role="group" aria-label={`${a.klant}, ${dagKort(a.datum)}`}>
                      <button type="button" className="ptd-chip" aria-pressed={keuzes[a.id] === 'binnen'} onClick={() => void kies([a.id], 'binnen')}>Binnen</button>
                      <button type="button" className="ptd-chip" aria-pressed={keuzes[a.id] === 'buiten'} onClick={() => void kies([a.id], 'buiten')}>Buiten</button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr><td colSpan={3}>Totaal binnen dienst</td><td colSpan={2}>{urenTekst(t.binnenMinuten)}</td></tr>
              <tr><td colSpan={3}>Totaal buiten dienst</td><td colSpan={2}>{urenTekst(t.buitenMinuten)}</td></tr>
              <tr><td colSpan={3}>Totaal PT-uren</td><td colSpan={2}>{urenTekst(ptMinuten)}</td></tr>
            </tfoot>
          </table>
        </div>
      )}

      <section className="ptd-sectie uren-bevestig" aria-label="Doorgeven">
        {teLaat && !alDoorgegeven ? <p className="ptd-tekst uren-dringend">De deadline was {deadlineTekst}. Geef je uren zo snel mogelijk door.</p> : null}
        {magDoorgeven ? (
          <p className="ptd-tekst">{t.openAantal > 0 ? `Kies nog bij ${t.openAantal} ${t.openAantal === 1 ? 'afspraak' : 'afspraken'} binnen of buiten, dan kun je doorgeven.` : `Klopt alles? Geef je uren door${teLaat ? '' : ` voor ${deadlineTekst}`}, dan heeft Kane ze meteen.`}</p>
        ) : (
          <p className="ptd-tekst ptd-zacht">Je keuzes worden meteen bewaard. Deadline: {deadlineTekst}; doorgeven kan vanaf een week ervoor.</p>
        )}
        {magDoorgeven ? (
          <button type="button" className="ptd-knop ptd-knop--primair" onClick={() => void geefDoor()} disabled={bezig || t.openAantal > 0 || afspraken.length === 0}>
            <Send size={16} aria-hidden /> {alDoorgegeven ? 'Opnieuw doorgeven' : 'Uren doorgeven'}
          </button>
        ) : null}
        {fout ? <Foutmelding bericht={fout} /> : null}
      </section>
    </>
  )
}
