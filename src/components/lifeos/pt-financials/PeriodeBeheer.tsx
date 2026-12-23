'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { euro } from '@/lib/lifeos/pt-financials/geld'
import { finPost } from './api-post'

// Maanden en kwartalen afsluiten of heropenen. Afsluiten legt de cijfers vast
// (een later gewijzigd tarief of een nieuwe koppeling verandert ze niet meer);
// heropenen vraagt een reden en staat in het auditlog.

export interface PeriodeWeergave {
  maand: string
  label: string
  kanDicht: boolean
  dicht: { op: string; door: string; netto: number } | null
  correctie: { omzet: number; personeel: number; netto: number } | null
  ontbreekt: string[]
}

interface Props {
  code: string
  rijen: readonly PeriodeWeergave[]
  kwartalen: readonly { label: string; maanden: string[] }[]
}

export function PeriodeBeheer({ code, rijen, kwartalen }: Props) {
  const router = useRouter()
  const [fout, setFout] = useState<string | null>(null)
  const [bezig, setBezig] = useState<string | null>(null)
  const [heropen, setHeropen] = useState<{ maand: string; reden: string } | null>(null)
  const url = `/api/pt/${encodeURIComponent(code)}/financials/periodes`

  async function sluit(maanden: string[], label: string) {
    const open = rijen.filter((r) => maanden.includes(r.maand) && r.ontbreekt.length > 0)
    if (open.length > 0 && !window.confirm(`${label}: er ontbreken nog gegevens (${open.map((r) => r.label).join(', ')}). Toch afsluiten? De cijfers liggen dan vast tot je de maand heropent.`)) return
    setBezig(label)
    const f = await finPost(url, { actie: 'afsluiten', maanden })
    setBezig(null)
    setFout(f)
    if (!f) router.refresh()
  }

  async function bevestigHeropen() {
    if (!heropen) return
    setBezig(heropen.maand)
    const f = await finPost(url, { actie: 'heropenen', maand: heropen.maand, reden: heropen.reden })
    setBezig(null)
    setFout(f)
    if (!f) {
      setHeropen(null)
      router.refresh()
    }
  }

  return (
    <>
      {fout ? <p className="ptd-fout" role="alert">{fout}</p> : null}
      <div className="ptd-scroll">
        <table className="ptd-tabel finx-tabel">
          <caption className="sr-only">Periodes</caption>
          <thead>
            <tr><th scope="col">Maand</th><th scope="col">Status</th><th scope="col">Ontbreekt</th><th scope="col">Correcties na afsluiten</th><th scope="col"><span className="sr-only">Actie</span></th></tr>
          </thead>
          <tbody>
            {rijen.map((r) => (
              <tr key={r.maand}>
                <th scope="row">{r.label}</th>
                <td>
                  {r.dicht ? <><span className="ptd-badge">Afgesloten</span> <span className="finx-meta">{new Date(r.dicht.op).toLocaleDateString('nl-NL')} door {r.dicht.door}</span></> : r.kanDicht ? 'Open' : 'Loopt nog'}
                </td>
                <td className="finx-wrap">{r.ontbreekt.length ? r.ontbreekt.join(', ') : 'niets'}</td>
                <td className="finx-wrap">
                  {r.correctie ? `Nu ${euro(r.correctie.omzet)} omzet, ${euro(r.correctie.personeel)} personeel en ${euro(r.correctie.netto)} netto anders dan vastgelegd. Heropen en sluit opnieuw af om dit mee te nemen.` : r.dicht ? 'geen' : ''}
                </td>
                <td>
                  {r.dicht ? (
                    <button type="button" className="ptd-knop" disabled={!!bezig} onClick={() => setHeropen({ maand: r.maand, reden: '' })}>Heropenen</button>
                  ) : r.kanDicht ? (
                    <button type="button" className="ptd-knop" disabled={!!bezig} onClick={() => void sluit([r.maand], r.label)}>{bezig === r.label ? 'Bezig…' : 'Afsluiten'}</button>
                  ) : null}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {kwartalen.length ? (
        <div className="ptd-acties">
          {kwartalen.map((k) => (
            <button key={k.label} type="button" className="ptd-knop" disabled={!!bezig} onClick={() => void sluit(k.maanden, k.label)}>{bezig === k.label ? 'Bezig…' : `${k.label} afsluiten`}</button>
          ))}
        </div>
      ) : null}

      {heropen ? (
        <div className="finx-beheer" role="group" aria-labelledby="heropen-kop">
          <p id="heropen-kop" className="finx-meta">{rijen.find((r) => r.maand === heropen.maand)?.label} heropenen</p>
          <label className="finx-veld finx-breed">
            <span>Reden (komt in het auditlog)</span>
            <input type="text" value={heropen.reden} maxLength={300} onChange={(e) => setHeropen({ ...heropen, reden: e.target.value })} />
          </label>
          <div className="ptd-acties">
            <button type="button" className="ptd-knop ptd-knop--primair" disabled={!!bezig || heropen.reden.trim().length < 3} onClick={() => void bevestigHeropen()}>Heropenen</button>
            <button type="button" className="ptd-knop" onClick={() => setHeropen(null)}>Annuleren</button>
          </div>
        </div>
      ) : null}
    </>
  )
}
