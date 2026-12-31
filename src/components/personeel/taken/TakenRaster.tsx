'use client'

import { useMemo, useState } from 'react'
import { X } from 'lucide-react'
import { TAAK_SOORTEN, TAAK_SOORT_LABEL } from '@/lib/personeel/invoer'
import { isoWeekdag } from '@/lib/personeel/tijd'
import { feestdagOp } from '@/lib/personeel/feestdagen'
import { MOMENT_LABEL, kortWie, moetVandaag, opMoment, poetsPlan, ritme, takenVanVandaag, telGedaan, vakStaat, weekTeller, type Afvinking, type Taak, type VakStaat, type VandaagTaak, type WeekTeller } from '@/lib/personeel/taken'
import { dagKort, dagLang, dagenKort, klok, wanneerTekst } from '@/lib/personeel/taken-weergave'
import { useAfvinken } from './AfvinkContext'

// De taken als spreadsheet (opdracht Kane 31-12-2026): een blad met smalle
// rijen en vaste kolommen, de lijsten als tussenkop. Een tik op een cel vinkt af
// (wie; op de dag zelf ook hoe laat), nogmaals tikken haalt het weg. Een dag laat
// zien wat die dag moet, met wat gedaan is onderaan bij Afgevinkt; van het
// poetsrooster alleen wat aan de beurt is. "Alles" is de hele lijst. De kolom
// Week telt altijd de hele week, ook als je maar een dag ziet.

const STATUS: Record<WeekTeller['status'], string> = { gehaald: 'gehaald', bezig: 'nog te doen', achter: 'loopt achter', vrij: '' }

function Teller({ teller }: { teller: WeekTeller }) {
  return (
    <span className={`pa-teller pa-teller--${teller.status}`} title={`${teller.gedaan} van ${teller.minimum}, ${STATUS[teller.status]}`}>
      {teller.gedaan}/{teller.minimum}<span className="sr-only">, {STATUS[teller.status]}</span>
    </span>
  )
}

const STAAT: Record<VakStaat, string> = { gedaan: '', open: 'nog te doen', gemist: 'niet gedaan', los: 'niet afgevinkt', straks: 'nog niet aan de beurt' }

function Vakje({ taak, datum, metTijd, moetNu }: { taak: Taak; datum: string; metTijd: boolean; moetNu: boolean }) {
  const { vak, wissel, isBezig, vandaag } = useAfvinken()
  const vinkje = vak(taak.id, datum)
  const staat = vakStaat(taak, datum, vinkje !== null, vandaag, moetNu)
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
        {staat === 'open' || (staat === 'los' && datum === vandaag && metTijd) ? <i aria-hidden /> : null}
      </button>
    </td>
  )
}

function wanneer(t: Taak, beurten: readonly number[]): string {
  if (ritme(t) === 'week') return `${t.minPerWeek ?? 1}x: ${dagenKort(beurten)}`
  if (ritme(t) === 'dag' && t.dagen.length === 7 && t.moment !== 'vrij' && t.moment !== 'afsluiten') return MOMENT_LABEL[t.moment].toLowerCase()
  return wanneerTekst(t)
}

function Rij({ taak, dagen, week, beurten, moetNu }: { taak: Taak; dagen: string[]; week: string[]; beurten: readonly number[]; moetNu: boolean }) {
  const { afvinkingen, vandaag } = useAfvinken()
  const teller = weekTeller(taak, afvinkingen, week, vandaag)
  return (
    <tr>
      <th scope="row" className="pa-taaknaam">
        {taak.uitleg ? <details className="pa-uitleg"><summary>{taak.titel}<span className="sr-only">, uitleg</span></summary><p>{taak.uitleg}</p></details> : taak.titel}
      </th>
      <td className="pa-wanneer">{wanneer(taak, beurten)}</td>
      {dagen.map((d) => <Vakje key={d} taak={taak} datum={d} metTijd={dagen.length === 1} moetNu={moetNu} />)}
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

type Filter = 'vandaag' | 'alles'

/** De taken die op deze dag op de lijst horen, gedaan of niet. Een dag vooruit volgt de verdeling. */
function voorDag(taken: Taak[], afvinkingen: readonly Afvinking[], week: string[], dag: string, vandaag: string, plan: ReadonlyMap<string, number[]>): VandaagTaak[] {
  const lijst = takenVanVandaag(taken, afvinkingen, week, dag).filter((i) => i.soort === 'verplicht' || i.afgevinkt)
  return dag <= vandaag ? lijst : lijst.filter((i) => ritme(i.taak) !== 'week' || plan.get(i.taak.id)?.includes(isoWeekdag(dag)))
}

/** `dagen` = de kolommen op het scherm, `week` = alle zeven dagen om te tellen. */
export function TakenRaster({ taken, dagen, week }: { taken: Taak[]; dagen: string[]; week: string[] }) {
  const { afvinkingen, vandaag } = useAfvinken()
  const eenDag = dagen.length === 1
  const [filter, setFilter] = useState<Filter>(eenDag ? 'vandaag' : 'alles')
  const dag = eenDag ? dagen[0] : vandaag
  const metDag = eenDag || week.includes(vandaag)
  const plan = useMemo(() => poetsPlan(taken), [taken])
  const lijst = metDag ? voorDag(taken, afvinkingen, week, dag, vandaag, plan) : []
  const moetNu = new Set(lijst.map((i) => i.taak.id))
  const nog = moetVandaag(lijst)
  const vanDeDag = metDag && filter === 'vandaag'
  const af = new Set(vanDeDag && eenDag ? lijst.filter((i) => i.afgevinkt).map((i) => i.taak.id) : [])
  const toon = vanDeDag ? lijst.map((i) => i.taak) : taken
  const groepen = [
    ...TAAK_SOORTEN.map((s) => ({ sleutel: s as string, label: TAAK_SOORT_LABEL[s], taken: toon.filter((t) => t.soort === s && !af.has(t.id)), telt: lijst.filter((i) => i.taak.soort === s) })),
    { sleutel: 'af', label: 'Afgevinkt', taken: toon.filter((t) => af.has(t.id)), telt: [] },
  ].filter((g) => g.taken.length > 0)
  const naam = dag === vandaag ? 'Vandaag' : dagKort(dag)

  return (
    <section className="pa-blad-blok" aria-label="Takenlijst">
      {metDag ? (
        <div className="pa-blad-balk">
          <div className="pa-rij" role="group" aria-label="Welke taken">
            <button type="button" className="ptd-chip" aria-pressed={filter === 'vandaag'} onClick={() => setFilter('vandaag')}>{naam} <small>{lijst.length}</small></button>
            <button type="button" className="ptd-chip" aria-pressed={filter === 'alles'} onClick={() => setFilter('alles')}>Alles <small>{taken.length}</small></button>
          </div>
          <p aria-live="polite">
            <b>{lijst.length - nog}</b> van {lijst.length} afgevinkt
            {dag !== vandaag ? null : nog === 0 ? '. Alles van vandaag is gedaan.' : <>, nog <strong>{nog}</strong></>}
          </p>
        </div>
      ) : null}
      {groepen.length === 0 ? <p className="ptd-hint">Er staat niets op de lijst.</p> : (
        <div className="pa-blad-wrap">
          <table className="pa-blad" data-een-dag={eenDag || undefined}>
            <thead>
              <tr>
                <th scope="col" className="pa-taaknaam">Taak</th>
                <th scope="col" className="pa-wanneer">Wanneer</th>
                {dagen.map((d) => <DagKop key={d} dag={d} />)}
                <th scope="col" className="pa-weekkolom">Week</th>
              </tr>
            </thead>
            {groepen.map((g) => (
              <tbody key={g.sleutel} data-af={g.sleutel === 'af' ? '' : undefined}>
                <tr className="pa-blad-kop">
                  <th scope="rowgroup" colSpan={dagen.length + 3}>
                    <span>{g.label}{g.sleutel === 'af' ? <small>{g.taken.length}</small> : g.telt.length > 0 ? <small>{naam.toLowerCase()} {g.telt.filter((i) => i.afgevinkt).length} van {g.telt.length} gedaan</small> : null}</span>
                  </th>
                </tr>
                {opMoment(g.taken).map((t) => <Rij key={t.id} taak={t} dagen={dagen} week={week} beurten={plan.get(t.id) ?? []} moetNu={moetNu.has(t.id)} />)}
              </tbody>
            ))}
          </table>
        </div>
      )}
      {vanDeDag && eenDag ? <p className="ptd-hint">Van het poetsrooster staat hier wat vandaag aan de beurt is. Iets anders gepoetst, of een taak voor als het nodig is? Die vink je af bij Alles.</p> : null}
    </section>
  )
}
