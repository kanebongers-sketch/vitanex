import Link from 'next/link'
import { AlertTriangle } from 'lucide-react'
import type { Rangrij, Waarschuwing } from '@/lib/lifeos/pt-financials/dashboard'
import { euro, procent } from '@/lib/lifeos/pt-financials/geld'
import type { Resultaat } from '@/lib/lifeos/pt-financials/resultaat'

// Bouwstenen van PT Financials (puur weergave): KPI-tegel, ontbrekende
// gegevens, waarschuwingen en de vestigingsvergelijking.

export function Kpi({ label, waarde, sub, accent = false, negatief = false }: { label: string; waarde: string; sub?: string; accent?: boolean; negatief?: boolean }) {
  return (
    <div className="finx-kpi" data-accent={accent || undefined} data-negatief={negatief || undefined}>
      <p className="finx-kpi-label">{label}</p>
      <p className="finx-kpi-waarde">{waarde}</p>
      {sub ? <p className="finx-kpi-sub">{sub}</p> : null}
    </div>
  )
}

/** Wat er ontbreekt om volledig te rekenen. Nooit geschat: alleen gemeld. */
export function Ontbreekt({ r, code }: { r: Resultaat; code: string }) {
  const o = r.ontbreekt
  const regels = [
    o.transactiesZonderPt > 0 ? <>{o.transactiesZonderPt} incasso&apos;s zijn nog niet aan een PT&apos;er gekoppeld. <Link className="ptd-link" href={`/${code}/financials/import?tab=koppelen`}>Koppelen</Link></> : null,
    o.transactiesZonderVestiging > 0 ? <>{o.transactiesZonderVestiging} incasso&apos;s hebben geen herkende vestiging. <Link className="ptd-link" href={`/${code}/financials/vestigingen`}>Vestigingsnamen instellen</Link></> : null,
    o.sessiesZonderTarief > 0 ? <>{o.sessiesZonderTarief} gegeven sessies hebben geen tarief: daar is niets voor gerekend. <Link className="ptd-link" href={`/${code}/financials/medewerkers`}>Tarieven instellen</Link></> : null,
    o.sessiesZonderTijd > 0 ? <>{o.sessiesZonderTijd} sessies hebben geen begintijd: alleen de bonus is gerekend, het uurloon buiten werktijd niet.</> : null,
    o.uurloonOntbreekt > 0 ? <>{o.uurloonOntbreekt} sessies buiten werktijd zonder ingevuld uurloon. <Link className="ptd-link" href={`/${code}/financials/medewerkers`}>Uurloon invullen</Link></> : null,
  ].filter(Boolean)
  if (regels.length === 0) return null
  return (
    <section className="finx-ontbreekt" aria-labelledby="fin-ontbreekt-kop">
      <h2 id="fin-ontbreekt-kop"><AlertTriangle size={16} aria-hidden /> Nog niet compleet</h2>
      <ul>{regels.map((r, i) => <li key={i}>{r}</li>)}</ul>
    </section>
  )
}

const SOORT_LABEL: Record<Waarschuwing['soort'], string> = { verlies: 'Verlies', marge: 'Lage marge', personeel: 'Personeel', omzet: 'Omzet daalt', kosten: 'Kosten stijgen' }

export function Waarschuwingen({ lijst }: { lijst: readonly Waarschuwing[] }) {
  if (lijst.length === 0) return null
  return (
    <section className="ptd-sectie" aria-labelledby="fin-waarsch-kop">
      <div className="ptd-sectiekop">
        <h2 id="fin-waarsch-kop">Waarschuwingen</h2>
        <span>{lijst.length}</span>
      </div>
      <ul className="ptd-lijst">
        {lijst.map((w, i) => (
          <li key={i} className="ptd-rij">
            <div className="ptd-rij-kop">
              <span className="ptd-naam">{w.wie}</span>
              <span className="ptd-badge ptd-badge--let-op">{SOORT_LABEL[w.soort]}</span>
            </div>
            <p className="ptd-meta"><span>{w.tekst}</span></p>
          </li>
        ))}
      </ul>
    </section>
  )
}

export function VestigingTabel({ rijen, code, zoek }: { rijen: readonly Rangrij[]; code: string; zoek: string }) {
  const metOmzet = rijen.filter((v) => v.r.omzet.excl > 0)
  const mediaan = metOmzet.length > 0 ? [...metOmzet].sort((a, b) => (a.r.marges.operationeel ?? 0) - (b.r.marges.operationeel ?? 0))[Math.floor(metOmzet.length / 2)].r.marges.operationeel : null
  return (
    <div className="ptd-scroll">
      <table className="ptd-tabel finx-tabel">
        <caption className="sr-only">Vestigingen vergeleken</caption>
        <thead>
          <tr>
            <th scope="col">#</th>
            <th scope="col">Vestiging</th>
            <th scope="col">Omzet</th>
            <th scope="col">Personeel</th>
            <th scope="col">Overige kosten</th>
            <th scope="col">Resultaat</th>
            <th scope="col">Marge</th>
            <th scope="col">Abonnementen</th>
            <th scope="col">Omzet per abonnement</th>
          </tr>
        </thead>
        <tbody>
          {rijen.map((v, i) => {
            const onder = v.r.operationeel < 0 || (mediaan !== null && v.r.marges.operationeel !== null && v.r.marges.operationeel < mediaan - 1000)
            return (
              <tr key={v.id} data-onder={onder || undefined}>
                <td>{i + 1}</td>
                <th scope="row"><Link className="ptd-link" href={`/${code}/financials/vestigingen/${v.id}?${zoek}`}>{v.naam}</Link>{onder ? <span className="ptd-badge ptd-badge--let-op">Ondermaats</span> : null}</th>
                <td>{euro(v.r.omzet.excl)}</td>
                <td>{euro(v.r.personeel.totaal)}</td>
                <td>{euro(v.r.kosten.operationeel + v.r.vasteVestigingskosten)}</td>
                <td className={v.r.operationeel < 0 ? 'finx-neg' : undefined}>{euro(v.r.operationeel)}</td>
                <td>{procent(v.r.marges.operationeel)}</td>
                <td>{v.abonnementen}</td>
                <td>{v.abonnementen > 0 ? euro(Math.round(v.r.omzet.excl / v.abonnementen)) : '–'}</td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}
