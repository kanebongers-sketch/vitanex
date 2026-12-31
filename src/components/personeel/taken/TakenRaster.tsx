'use client'

import { useState } from 'react'
import { X } from 'lucide-react'
import { TAAK_SOORTEN, TAAK_SOORT_LABEL } from '@/lib/personeel/invoer'
import { feestdagOp } from '@/lib/personeel/feestdagen'
import { MOMENT_LABEL, kortWie, moetVandaag, opMoment, ritme, takenVanVandaag, telGedaan, vakStaat, weekTeller, type Taak, type VakStaat, type WeekTeller } from '@/lib/personeel/taken'
import { dagKort, dagLang, klok, wanneerTekst } from '@/lib/personeel/taken-weergave'
import { useAfvinken } from './AfvinkContext'

// De taken als spreadsheet (opdracht Kane 31-12-2026): een blad met smalle
// rijen en vaste kolommen, de lijsten als tussenkop. Een tik op een cel vinkt af
// (wie; op de dag zelf ook hoe laat), nogmaals tikken haalt het weg. "Te doen"
// laat alleen zien wat vandaag nog open staat. De kolom Week telt altijd de hele
// week, ook als je maar een dag ziet.

const STATUS: Record<WeekTeller['status'], string> = { gehaald: 'gehaald', bezig: 'nog te doen', achter: 'loopt achter', vrij: '' }

function Teller({ teller }: { teller: WeekTeller }) {
  return (
    <span className={`pa-teller pa-teller--${teller.status}`} title={`${teller.gedaan} van ${teller.minimum}, ${STATUS[teller.status]}`}>
      {teller.gedaan}/{teller.minimum}<span className="sr-only">, {STATUS[teller.status]}</span>
    </span>
  )
}

const STAAT: Record<VakStaat, string> = { gedaan: '', open: 'nog te doen', gemist: 'niet gedaan', los: 'niet afgevinkt', straks: 'nog niet aan de beurt' }

function Vakje({ taak, datum, metTijd }: { taak: Taak; datum: string; metTijd: boolean }) {
  const { vak, wissel, isBezig, vandaag } = useAfvinken()
  const vinkje = vak(taak.id, datum)
  const staat = vakStaat(taak, datum, vinkje !== null, vandaag)
  const wie = vinkje ? `${vinkje.door} om ${klok(vinkje.gedaanOp)}` : null
  return (
    <td className="pa-cel" data-vandaag={datum === vandaag ? '' : undefined} data-staat={staat}>
      <button
        type="button"
        className="pa-vak"
        aria-pressed={vinkje !== null}
        aria-label={`${taak.titel}, ${dagLang(datum)}: ${wie ? `gedaan door ${wie}` : STAAT[staat]}`}
        title={wie ?? undefined}
        disabled={staat === 'straks'}
        aria-busy={isBezig(taak.id, datum) || undefined}
        onClick={() => wissel(taak.id, datum, taak.titel)}
      >
        {vinkje ? <><b>{kortWie(vinkje.door)}</b>{metTijd ? <span>{klok(vinkje.gedaanOp)}</span> : null}</> : null}
        {staat === 'gemist' ? <X size={14} aria-hidden /> : null}
        {staat === 'open' || (staat === 'los' && datum === vandaag) ? <i aria-hidden /> : null}
      </button>
    </td>
  )
}

function wanneer(t: Taak): string {
  if (ritme(t) === 'week') return `${t.minPerWeek ?? 1}x per week`
  if (ritme(t) === 'dag' && t.dagen.length === 7 && t.moment !== 'vrij' && t.moment !== 'afsluiten') return MOMENT_LABEL[t.moment].toLowerCase()
  return wanneerTekst(t)
}

function Rij({ taak, dagen, week }: { taak: Taak; dagen: string[]; week: string[] }) {
  const { afvinkingen, vandaag } = useAfvinken()
  const teller = weekTeller(taak, afvinkingen, week, vandaag)
  return (
    <tr>
      <th scope="row" className="pa-taaknaam">
        {taak.uitleg ? <details className="pa-uitleg"><summary>{taak.titel}<span className="sr-only">, uitleg</span></summary><p>{taak.uitleg}</p></details> : taak.titel}
      </th>
      <td className="pa-wanneer">{wanneer(taak)}</td>
      {dagen.map((d) => <Vakje key={d} taak={taak} datum={d} metTijd={dagen.length === 1} />)}
      <td className="pa-weekkolom">{teller.minimum !== null ? <Teller teller={teller} /> : `${telGedaan(taak.id, afvinkingen, week)}x`}</td>
    </tr>
  )
}

function DagKop({ dag }: { dag: string }) {
  const { vandaag } = useAfvinken()
  const feest = feestdagOp(dag)
  return (
    <th scope="col" className="pa-dagkop" data-vandaag={dag === vandaag ? '' : undefined} aria-current={dag === vandaag ? 'date' : undefined} title={feest ?? undefined}>
      {dagKort(dag)} <b>{Number(dag.slice(8, 10))}</b>
      {feest ? <small className="pa-feestdag">{feest}</small> : null}
    </th>
  )
}

/** `dagen` = de kolommen op het scherm, `week` = alle zeven dagen om te tellen. */
export function TakenRaster({ taken, dagen, week }: { taken: Taak[]; dagen: string[]; week: string[] }) {
  const { afvinkingen, vandaag } = useAfvinken()
  // Bij "Te doen" ligt vast wat er toen open stond: een vinkje blijft in beeld, zodat je het nog terug kunt halen.
  const [open, setOpen] = useState<ReadonlySet<string> | null>(null)
  const nuWeek = week.includes(vandaag)
  const vandaagTaken = nuWeek ? takenVanVandaag(taken, afvinkingen, week, vandaag) : []
  const teDoen = vandaagTaken.filter((i) => i.soort === 'verplicht' && !i.afgevinkt)
  const nog = moetVandaag(vandaagTaken)
  const later = teDoen.length - nog
  const toon = open && nuWeek ? taken.filter((t) => open.has(t.id)) : taken

  return (
    <section className="pa-blad-blok" aria-label="Takenlijst">
      {nuWeek ? (
        <div className="pa-blad-balk">
          <div className="pa-rij" role="group" aria-label="Welke taken">
            <button type="button" className="ptd-chip" aria-pressed={!open} onClick={() => setOpen(null)}>Alles <small>{taken.length}</small></button>
            <button type="button" className="ptd-chip" aria-pressed={open !== null} onClick={() => setOpen(new Set(teDoen.map((i) => i.taak.id)))}>Te doen <small>{teDoen.length}</small></button>
          </div>
          <p aria-live="polite">{nog === 0 ? 'Alles wat vandaag moet is gedaan.' : <>Vandaag nog <strong>{nog}</strong></>}{later > 0 ? <>{nog === 0 ? ' ' : ', '}deze week nog <b>{later}</b></> : null}</p>
        </div>
      ) : null}
      {toon.length === 0 ? <p className="ptd-hint">Er staat niets meer open.</p> : (
        <div className="pa-blad-wrap">
          <table className="pa-blad" data-een-dag={dagen.length === 1 || undefined}>
            <thead>
              <tr>
                <th scope="col" className="pa-taaknaam">Taak</th>
                <th scope="col" className="pa-wanneer">Wanneer</th>
                {dagen.map((d) => <DagKop key={d} dag={d} />)}
                <th scope="col" className="pa-weekkolom">Week</th>
              </tr>
            </thead>
            {TAAK_SOORTEN.map((s) => {
              const lijst = opMoment(toon.filter((t) => t.soort === s))
              if (lijst.length === 0) return null
              const vast = vandaagTaken.filter((i) => i.taak.soort === s && i.soort === 'verplicht')
              return (
                <tbody key={s}>
                  <tr className="pa-blad-kop">
                    <th scope="rowgroup" colSpan={dagen.length + 3}>
                      <span>{TAAK_SOORT_LABEL[s]}{vast.length > 0 ? <small>vandaag {vast.filter((i) => i.afgevinkt).length} van {vast.length}</small> : null}</span>
                    </th>
                  </tr>
                  {lijst.map((t) => <Rij key={t.id} taak={t} dagen={dagen} week={week} />)}
                </tbody>
              )
            })}
          </table>
        </div>
      )}
    </section>
  )
}
