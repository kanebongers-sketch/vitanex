import { TAAK_SOORTEN, TAAK_SOORT_LABEL } from '@/lib/personeel/invoer'
import type { AchterstandRegel, TaakHistorie } from '@/lib/personeel/taken-overzicht'
import { dagKort } from '@/lib/personeel/taken-weergave'

// Het overzicht voor de clubmanager en de regiomanager (server): wat deze week
// niet gedaan is, en per taak hoe vaak hij de laatste weken gedaan is tegenover
// het minimum. Zoals het overzicht in AI Your Gym.

export function Achterstand({ regels }: { regels: AchterstandRegel[] }) {
  if (regels.length === 0) return <p className="ptd-hint pa-status-af">Alles wat moest, is gedaan.</p>
  return (
    <div className="pa-blad-wrap">
      <table className="pa-blad pa-blad--tekst">
        <thead><tr><th scope="col" className="pa-taaknaam">Taak</th><th scope="col">Lijst</th><th scope="col">Niet gedaan</th></tr></thead>
        <tbody>
          {regels.map((r) => (
            <tr key={r.taak.id}>
              <th scope="row" className="pa-taaknaam">{r.taak.titel}</th>
              <td>{TAAK_SOORT_LABEL[r.taak.soort]}</td>
              <td className="pa-status-open">{r.gemisteDagen.length > 0 ? r.gemisteDagen.map(dagKort).join(', ') : `nog ${r.tekort}x${r.definitief ? ' te weinig' : ' nodig'}`}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

function procent(score: number | null): string {
  return score === null ? '' : `${Math.round(score * 100)}%`
}

export function Historie({ rijen, weekNummers }: { rijen: TaakHistorie[]; weekNummers: number[] }) {
  const met = rijen.filter((r) => r.norm !== null)
  if (met.length === 0) return <p className="ptd-hint">Nog geen taken met vaste dagen of een minimum per week.</p>
  return (
    <div className="pa-blad-wrap">
      <table className="pa-blad">
        <thead>
          <tr>
            <th scope="col" className="pa-taaknaam">Taak</th>
            <th scope="col" className="pa-wanneer">Minimaal</th>
            {weekNummers.map((w) => <th key={w} scope="col" className="pa-dagkop">Week <b>{w}</b></th>)}
            <th scope="col" className="pa-weekkolom">Score</th>
          </tr>
        </thead>
        {TAAK_SOORTEN.map((s) => {
          const lijst = met.filter((r) => r.taak.soort === s)
          if (lijst.length === 0) return null
          return (
            <tbody key={s}>
              <tr className="pa-blad-kop"><th scope="rowgroup" colSpan={weekNummers.length + 3}><span>{TAAK_SOORT_LABEL[s]}</span></th></tr>
              {lijst.map((r) => (
                <tr key={r.taak.id}>
                  <th scope="row" className="pa-taaknaam">{r.taak.titel}</th>
                  <td className="pa-wanneer">{r.norm}x per week</td>
                  {r.perWeek.map((n, i) => (
                    <td key={weekNummers[i]} className="pa-cel" data-gehaald={n !== null && r.norm !== null && n >= r.norm ? '' : undefined}>{n ?? 'nieuw'}</td>
                  ))}
                  <td className="pa-weekkolom">{procent(r.score)}</td>
                </tr>
              ))}
            </tbody>
          )
        })}
      </table>
    </div>
  )
}
