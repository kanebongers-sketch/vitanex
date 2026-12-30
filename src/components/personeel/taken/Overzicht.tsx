import { TAAK_SOORTEN, TAAK_SOORT_LABEL } from '@/lib/personeel/invoer'
import type { AchterstandRegel, TaakHistorie } from '@/lib/personeel/taken-overzicht'
import { dagKort } from '@/lib/personeel/taken-weergave'

// Het overzicht voor de clubmanager en de regiomanager (server): wat deze week
// niet gedaan is, en per taak hoe vaak hij de laatste weken gedaan is tegenover
// het minimum. Zoals het overzicht in AI Your Gym.

export function Achterstand({ regels }: { regels: AchterstandRegel[] }) {
  if (regels.length === 0) return <p className="ptd-hint pa-status-af">Alles wat moest, is gedaan.</p>
  return (
    <ul className="ptd-lijst">
      {regels.map((r) => (
        <li key={r.taak.id} className="pa-taak-rij">
          <span>
            {r.taak.titel} <small>{TAAK_SOORT_LABEL[r.taak.soort]}</small>
          </span>
          <small className="pa-status-open">
            {r.gemisteDagen.length > 0
              ? `niet op ${r.gemisteDagen.map(dagKort).join(', ')}`
              : `nog ${r.tekort}x${r.definitief ? ' te weinig' : ' nodig'}`}
          </small>
        </li>
      ))}
    </ul>
  )
}

function procent(score: number | null): string {
  return score === null ? '' : `${Math.round(score * 100)}%`
}

export function Historie({ rijen, weekNummers }: { rijen: TaakHistorie[]; weekNummers: number[] }) {
  const met = rijen.filter((r) => r.norm !== null)
  if (met.length === 0) return <p className="ptd-hint">Nog geen taken met vaste dagen of een minimum per week.</p>
  return (
    <>
      {TAAK_SOORTEN.map((s) => {
        const lijst = met.filter((r) => r.taak.soort === s)
        if (lijst.length === 0) return null
        return (
          <div key={s} className="pa-raster-wrap">
            <table className="pa-raster pa-historie">
              <caption className="pa-raster-kop">{TAAK_SOORT_LABEL[s]}</caption>
              <thead>
                <tr>
                  <th scope="col" className="pa-taaknaam">Taak</th>
                  {weekNummers.map((w) => <th key={w} scope="col" className="pa-dagkop">Week {w}</th>)}
                  <th scope="col" className="pa-weekkolom">Score</th>
                </tr>
              </thead>
              <tbody>
                {lijst.map((r) => (
                  <tr key={r.taak.id}>
                    <th scope="row" className="pa-taaknaam"><span>{r.taak.titel}</span><small>minimaal {r.norm}x per week</small></th>
                    {r.perWeek.map((n, i) => (
                      <td key={weekNummers[i]} className="pa-cel" data-gehaald={n !== null && r.norm !== null && n >= r.norm ? '' : undefined}>{n ?? <span className="pa-zacht">nieuw</span>}</td>
                    ))}
                    <td className="pa-weekkolom">{procent(r.score)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )
      })}
    </>
  )
}
