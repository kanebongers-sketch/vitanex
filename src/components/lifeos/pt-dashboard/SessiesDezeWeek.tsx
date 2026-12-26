'use client'

import { useMemo, useState } from 'react'
import { Check, X } from 'lucide-react'
import type { PtKlant } from '@/lib/lifeos/pt-dashboard/abonnementen'
import { plusDagen } from '@/lib/lifeos/pt-dashboard/abonnementen'
import { DUREN, leesSessie, SESSIE_LABEL, sessiesWeek, teltAlsSessie, type Sessie, type SessieUitkomst } from '@/lib/lifeos/pt-dashboard/sessies'
import { leesLeeg, ptApi } from './api'

// Sessies deze week (besluit Kane 23-12-2026): per klant hoeveel sessies het
// abonnement belooft en hoeveel er gebruikt zijn. Een tik: Gegeven (vandaag,
// 60 minuten). Niet doorgegaan opent op tijd afgezegd, binnen 24 uur afgezegd
// en no-show. Andere dag of duur staat ingeklapt. Een tik op een vastgelegde
// sessie maakt hem ongedaan. Binnen 24 uur afgezegd en no-show tellen als sessie.

interface Props {
  code: string
  vandaag: string
  klanten: readonly PtKlant[]
  begin: readonly Sessie[]
}

const DAG_NAAM = new Intl.DateTimeFormat('nl-NL', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' })
const dagLabel = (dag: string, vandaag: string) => (dag === vandaag ? 'vandaag' : DAG_NAAM.format(new Date(`${dag}T12:00:00Z`)).replace(/\./g, ''))

const AFZEG: SessieUitkomst[] = ['afgezegd', 'laat_afgezegd', 'no_show']

export function SessiesDezeWeek({ code, vandaag, klanten, begin }: Props) {
  const [sessies, setSessies] = useState<Sessie[]>([...begin])
  const [dag, setDag] = useState(vandaag)
  const [duur, setDuur] = useState(60)
  const [bezig, setBezig] = useState<string | null>(null)
  const [afzeggen, setAfzeggen] = useState<string | null>(null)
  const [fout, setFout] = useState<string | null>(null)
  const week = useMemo(() => sessiesWeek(klanten, sessies, vandaag), [klanten, sessies, vandaag])
  const dagen = useMemo(() => {
    const uit: string[] = []
    for (let d = week.maandag; d <= vandaag; d = plusDagen(d, 1)) uit.push(d)
    return uit.reverse()
  }, [week.maandag, vandaag])

  if (week.rijen.length === 0) return null

  async function leg(klantId: string, uitkomst: SessieUitkomst) {
    setBezig(klantId)
    setFout(null)
    const uit = await ptApi(code, `klanten/${klantId}/sessies`, 'POST', { datum: dag, uitkomst, begintijd: null, duurMin: duur }, leesSessie)
    setBezig(null)
    if (!uit.ok) return setFout(uit.fout)
    setAfzeggen(null)
    setSessies((s) => [...s, uit.waarde])
  }

  async function haalWeg(s: Sessie) {
    if (!window.confirm(`${SESSIE_LABEL[s.uitkomst]} op ${dagLabel(s.datum, vandaag)} ongedaan maken?`)) return
    setBezig(s.klantId)
    setFout(null)
    const uit = await ptApi(code, `klanten/${s.klantId}/sessies/${s.id}`, 'DELETE', undefined, leesLeeg)
    setBezig(null)
    if (!uit.ok) return setFout(uit.fout)
    setSessies((lijst) => lijst.filter((x) => x.id !== s.id))
  }

  return (
    <section className="ptd-sectie" aria-labelledby="sessies-kop">
      <div className="ptd-sectiekop">
        <h2 id="sessies-kop">Sessies deze week</h2>
        <span>{week.open === 0 ? 'alles gedaan' : `${week.open} nog open`}</span>
      </div>
      <details className="ptd-sessies-dag">
        <summary>{dag === vandaag && duur === 60 ? 'Vandaag, 60 min' : `${dagLabel(dag, vandaag)}, ${duur} min`} · andere dag of duur</summary>
        <label htmlFor="sessie-dag">Dag</label>
        <select id="sessie-dag" className="ptd-invoer" value={dag} onChange={(e) => setDag(e.target.value)}>
          {dagen.map((d) => <option key={d} value={d}>{dagLabel(d, vandaag)}</option>)}
        </select>
        <label htmlFor="sessie-duur">Duur</label>
        <select id="sessie-duur" className="ptd-invoer" value={duur} onChange={(e) => setDuur(Number(e.target.value))}>
          {DUREN.map((d) => <option key={d} value={d}>{d} min</option>)}
        </select>
      </details>
      <ul className="ptd-lijst ptd-lijst--raster">
        {week.rijen.map(({ klant, stand }) => (
          <li key={klant.id} className="ptd-rij ptd-sessie-rij">
            <div className="ptd-rij-kop">
              <span className="ptd-naam">{klant.naam}</span>
              <span className={`ptd-badge${stand.open > 0 ? '' : ' ptd-badge--accent'}`}>
                {stand.gebruikt} van {stand.verwacht}
              </span>
            </div>
            {stand.sessies.length > 0 ? (
              <div className="ptd-sessie-chips">
                {stand.sessies.map((s) => (
                  <button
                    key={s.id}
                    type="button"
                    className={`ptd-badge${teltAlsSessie(s.uitkomst) && s.uitkomst !== 'gegeven' ? ' ptd-badge--let-op' : ''}`}
                    onClick={() => void haalWeg(s)}
                    disabled={bezig === klant.id}
                    aria-label={`${SESSIE_LABEL[s.uitkomst]} op ${dagLabel(s.datum, vandaag)}, tik om ongedaan te maken`}
                  >
                    {s.uitkomst === 'gegeven' ? <Check size={12} aria-hidden /> : <X size={12} aria-hidden />} {dagLabel(s.datum, vandaag)}{s.begintijd ? ` ${s.begintijd}` : ''} · {SESSIE_LABEL[s.uitkomst]}
                  </button>
                ))}
              </div>
            ) : null}
            <div className="ptd-sessie-knoppen">
              <button type="button" className="ptd-knop ptd-knop--klein ptd-knop--primair" onClick={() => void leg(klant.id, 'gegeven')} disabled={bezig === klant.id}>
                <Check size={14} strokeWidth={2.4} aria-hidden /> Gegeven
              </button>
              {afzeggen === klant.id ? (
                AFZEG.map((u) => (
                  <button key={u} type="button" className="ptd-knop ptd-knop--klein" onClick={() => void leg(klant.id, u)} disabled={bezig === klant.id}>
                    {SESSIE_LABEL[u]}
                  </button>
                ))
              ) : (
                <button type="button" className="ptd-knop ptd-knop--klein" aria-expanded={false} onClick={() => setAfzeggen(klant.id)} disabled={bezig === klant.id}>
                  Niet doorgegaan
                </button>
              )}
            </div>
          </li>
        ))}
      </ul>
      <p className="ptd-hint">Binnen 24 uur afgezegd en no-show tellen als gebruikte sessie, zoals in de voorwaarden.</p>
      {fout ? <p className="ptd-fout" role="alert">{fout}</p> : null}
    </section>
  )
}
