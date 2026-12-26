import Link from 'next/link'
import { Check } from 'lucide-react'
import { dagKort } from '@/lib/lifeos/pt-dashboard/datum'
import { doorgeefStand, urenTekst, type UrenVanPt } from '@/lib/lifeos/pt-uren/uren'
import type { Bevestiging } from '@/lib/lifeos/pt-uren/bevestigingen-opslag'

// Voor Kane en de eigenaren: per PT'er de uren van de periode, wat nog niet
// meetelt, klanten die niet in de app staan, of de PT'er de uren heeft doorgegeven
// en hoeveel daarvan binnen en buiten dienst (zoals doorgegeven).

export interface TeamRij {
  uren: UrenVanPt
  nietInApp: number
  bevestiging: Bevestiging | null
}

function Bevestigd({ rij, deadline, vandaag }: { rij: TeamRij; deadline: string; vandaag: string }) {
  const b = rij.bevestiging
  const stand = doorgeefStand(deadline, vandaag, b?.bevestigdOp.slice(0, 10) ?? null)
  if (!b) return stand === 'te_laat' ? <span className="ptd-badge ptd-badge--let-op">te laat</span> : <span className="ptd-zacht">nog niet</span>
  const gewijzigd = b.ptMinuten !== rij.uren.ptMinuten
  return (
    <span className={gewijzigd ? 'ptd-badge ptd-badge--let-op' : 'ptd-badge ptd-badge--accent'}>
      <Check size={13} aria-hidden /> {dagKort(b.bevestigdOp.slice(0, 10))}{stand === 'laat_doorgegeven' ? ', te laat' : ''}{gewijzigd ? `, toen ${urenTekst(b.ptMinuten)}` : ''}
    </span>
  )
}

export function UrenTeam({ rijen, basis, deadline, vandaag }: { rijen: readonly TeamRij[]; basis: string; deadline: string; vandaag: string }) {
  const totaal = rijen.reduce((s, r) => s + r.uren.ptMinuten, 0)
  return (
    <div className="ptd-scroll">
      <table className="ptd-tabel">
        <thead>
          <tr>
            <th scope="col">PT&apos;er</th>
            <th scope="col">PT-uren</th>
            <th scope="col">Binnen</th>
            <th scope="col">Buiten</th>
            <th scope="col">Afspraken</th>
            <th scope="col">Telt nog niet</th>
            <th scope="col">Niet in app</th>
            <th scope="col">Doorgegeven</th>
          </tr>
        </thead>
        <tbody>
          {rijen.map((r) => (
            <tr key={r.uren.ptId}>
              <th scope="row"><Link className="ptd-link" href={`${basis}&pt=${r.uren.ptId}`}>{r.uren.naam}</Link></th>
              <td>{urenTekst(r.uren.ptMinuten)}</td>
              <td>{r.bevestiging?.binnenMinuten != null ? urenTekst(r.bevestiging.binnenMinuten) : <span className="ptd-zacht">-</span>}</td>
              <td>{r.bevestiging?.buitenMinuten != null ? urenTekst(r.bevestiging.buitenMinuten) : <span className="ptd-zacht">-</span>}</td>
              <td>{r.uren.afspraken.filter((a) => a.soort === 'pt').length}</td>
              <td>{r.uren.teVerbeteren.length > 0 ? <span className="ptd-badge ptd-badge--let-op">{r.uren.teVerbeteren.length}</span> : '0'}</td>
              <td>{r.nietInApp}</td>
              <td><Bevestigd rij={r} deadline={deadline} vandaag={vandaag} /></td>
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr>
            <td>Totaal</td>
            <td>{urenTekst(totaal)}</td>
            <td>{urenTekst(rijen.reduce((s, r) => s + (r.bevestiging?.binnenMinuten ?? 0), 0))}</td>
            <td>{urenTekst(rijen.reduce((s, r) => s + (r.bevestiging?.buitenMinuten ?? 0), 0))}</td>
            <td colSpan={4} />
          </tr>
        </tfoot>
      </table>
    </div>
  )
}
