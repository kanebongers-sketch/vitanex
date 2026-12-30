'use client'

import { Check } from 'lucide-react'
import { feestdagOp } from '@/lib/personeel/feestdagen'
import { MOMENT_LABEL, aanDeBeurt, kortWie, ritme, telGedaan, weekTeller, type Taak, type WeekTeller } from '@/lib/personeel/taken'
import { dagKort, dagLang, klok, wanneerTekst } from '@/lib/personeel/taken-weergave'
import { useAfvinken } from './AfvinkContext'

// Een lijst als raster, zoals het tabblad in de Excel van Budel en de takenlijst
// in AI Your Gym: taken onder elkaar, de dagen naast elkaar. Een tik op een vakje
// vinkt af (wie en hoe laat); nogmaals tikken haalt het weg. Dagen in de
// toekomst zijn dicht; een vaste dag van een taak heeft een rand. De kolom Week
// telt altijd de hele week, ook als je maar een dag ziet.

const STATUS: Record<WeekTeller['status'], string> = { gehaald: 'gehaald', bezig: 'nog te doen', achter: 'loopt achter', vrij: '' }

export function Teller({ teller }: { teller: WeekTeller }) {
  if (teller.minimum === null) return null
  return (
    <span className={`pa-teller pa-teller--${teller.status}`} title={`${teller.gedaan} van ${teller.minimum}, ${STATUS[teller.status]}`}>
      {teller.gedaan}/{teller.minimum}<span className="sr-only">, {STATUS[teller.status]}</span>
    </span>
  )
}

function Vakje({ taak, datum }: { taak: Taak; datum: string }) {
  const { vak, wissel, isBezig, vandaag } = useAfvinken()
  const vinkje = vak(taak.id, datum)
  const toekomst = datum > vandaag
  const beurt = aanDeBeurt(taak, datum) && taak.dagen.length < 7
  const status = vinkje ? `gedaan door ${vinkje.door} om ${klok(vinkje.gedaanOp)}` : toekomst ? 'nog niet aan de beurt' : 'open'
  return (
    <td className="pa-cel" data-vandaag={datum === vandaag ? '' : undefined} data-beurt={beurt ? '' : undefined}>
      <button
        type="button"
        className="pa-vak"
        aria-pressed={vinkje !== null}
        aria-label={`${taak.titel}, ${dagLang(datum)}: ${status}`}
        title={vinkje ? `${vinkje.door} om ${klok(vinkje.gedaanOp)}` : undefined}
        disabled={toekomst}
        aria-busy={isBezig(taak.id, datum) || undefined}
        onClick={() => wissel(taak.id, datum, taak.titel)}
      >
        {vinkje ? (
          <>
            <span className="pa-vak-wie">{kortWie(vinkje.door)}</span>
            <span className="pa-vak-tijd">{klok(vinkje.gedaanOp)}</span>
          </>
        ) : !toekomst ? <Check className="pa-vak-hint" size={16} aria-hidden /> : null}
      </button>
    </td>
  )
}

function wanneer(t: Taak): string | null {
  const r = ritme(t)
  if (r !== 'dag') return wanneerTekst(t)
  if (t.dagen.length < 7) return `op ${wanneerTekst(t)}`
  return t.moment !== 'vrij' && t.moment !== 'afsluiten' ? MOMENT_LABEL[t.moment] : null
}

function Rij({ taak, dagen, week }: { taak: Taak; dagen: string[]; week: string[] }) {
  const { afvinkingen, vandaag } = useAfvinken()
  const teller = weekTeller(taak, afvinkingen, week, vandaag)
  const extra = wanneer(taak)
  return (
    <tr className="pa-rasterrij" data-status={teller.status}>
      <th scope="row" className="pa-taaknaam">
        <span>{taak.titel}</span>
        {extra ? <small>{extra}</small> : null}
        {taak.uitleg ? <details className="pa-uitleg"><summary>Uitleg<span className="sr-only"> bij {taak.titel}</span></summary><p>{taak.uitleg}</p></details> : null}
      </th>
      {dagen.map((d) => <Vakje key={d} taak={taak} datum={d} />)}
      <td className="pa-weekkolom">
        {teller.minimum !== null && ritme(taak) === 'week' ? <Teller teller={teller} /> : <span className="pa-zacht">{telGedaan(taak.id, afvinkingen, week)}x</span>}
      </td>
    </tr>
  )
}

/** `dagen` = de kolommen op het scherm, `week` = alle zeven dagen om te tellen. */
export function TakenRaster({ titel, taken, dagen, week }: { titel: string; taken: Taak[]; dagen: string[]; week: string[] }) {
  const { vandaag } = useAfvinken()
  const kopId = `pa-raster-${titel.toLowerCase().replace(/[^a-z]+/g, '-')}`
  if (taken.length === 0) return null
  return (
    <section className="pa-raster-blok" aria-labelledby={kopId}>
      <h2 id={kopId} className="pa-raster-kop">{titel}</h2>
      <div className="pa-raster-wrap">
        <table className="pa-raster" data-een-dag={dagen.length === 1 || undefined}>
          <thead>
            <tr>
              <th scope="col" className="pa-taaknaam">Taak</th>
              {dagen.map((d) => (
                <th key={d} scope="col" className="pa-dagkop" data-vandaag={d === vandaag ? '' : undefined} aria-current={d === vandaag ? 'date' : undefined}>
                  <span>{dagKort(d)}</span> <b>{Number(d.slice(8, 10))}</b>
                  {feestdagOp(d) ? <small className="pa-feestdag" title={feestdagOp(d) ?? undefined}>{feestdagOp(d)}</small> : null}
                </th>
              ))}
              <th scope="col" className="pa-weekkolom">Week</th>
            </tr>
          </thead>
          <tbody>
            {taken.map((t) => <Rij key={t.id} taak={t} dagen={dagen} week={week} />)}
          </tbody>
        </table>
      </div>
    </section>
  )
}
