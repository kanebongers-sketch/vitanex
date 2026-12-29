import Link from 'next/link'
import type { CSSProperties } from 'react'
import { VESTIGING_LABEL } from '@/lib/personeel/vestigingen'
import { isAfwezig, isOpen, type DagNotitie, type RoosterMedewerker, type WeekDienst } from '@/lib/personeel/rooster'
import { plaats, positie, uurBereik } from '@/lib/personeel/tijdlijn'
import { dagLabel } from './WeekRaster'
import { AgendaKlik } from './AgendaKlik'
import { feestdagOp } from '@/lib/personeel/feestdagen'

// De week als agenda (pc), zoals het rooster van Someren in Google Agenda:
// per dag een kolom, de uren van boven naar beneden, elke dienst een blok in
// de kleur van de medewerker. Open diensten grijs, "Geen afspraken" koraal,
// mededelingen blauwgrijs; notities zonder tijd staan bovenaan de dag.

interface Props {
  dagen: readonly string[]
  diensten: readonly WeekDienst[]
  notities: readonly DagNotitie[]
  medewerkers: ReadonlyMap<string, RoosterMedewerker>
  vandaag: string
  toonVestiging: boolean
  jij?: string | null
  /** Plannen: klik op een lege plek = nieuwe dienst (URL per dag, zonder begintijd). */
  nieuwHref?: (dag: string) => string
  /** Plannen: klik op een dienst = wijzigen. */
  wijzigHref?: (dienstId: string) => string
}

interface Blok {
  id: string
  begin: string
  eind: string
  titel: string
  sub: string | null
  klasse: string
  href?: string
}

function blokkenVan(dag: string, p: Props): Blok[] {
  const diensten = p.diensten.filter((d) => d.datum === dag).map((d): Blok => {
    const m = d.medewerkerId ? p.medewerkers.get(d.medewerkerId) : undefined
    const soort = isAfwezig(d) ? 'pa-blok--afwezig' : isOpen(d) ? 'pa-blok--open' : p.jij && d.medewerkerId === p.jij ? 'pa-blok--jij' : ''
    const label = isAfwezig(d) ? (d.uursoort === 'verlof' ? ' (verlof)' : ' (ziek)') : ''
    return {
      id: `d-${d.id}`,
      begin: d.begin,
      eind: d.eind,
      titel: isOpen(d) ? 'Open dienst' : `${m?.naam ?? 'Onbekend'}${label}`,
      sub: p.toonVestiging ? VESTIGING_LABEL[d.vestiging] : d.notitie,
      klasse: `${isOpen(d) ? '' : `pa-kleur-${m?.kleur ?? 'zand'}`} ${soort}`,
      href: p.wijzigHref?.(d.id),
    }
  })
  const notities = p.notities.filter((n) => n.datum === dag && n.van && n.tot).map((n): Blok => ({
    id: `n-${n.id}`,
    begin: n.van as string,
    eind: n.tot as string,
    titel: n.soort === 'geen_afspraken' ? 'Geen afspraken' : n.tekst,
    sub: n.soort === 'geen_afspraken' && n.tekst !== 'Geen afspraken' ? n.tekst : null,
    klasse: n.soort === 'geen_afspraken' ? 'pa-blok--geen' : 'pa-blok--mededeling',
  }))
  return [...diensten, ...notities]
}

export function WeekAgenda(p: Props) {
  const perDag = new Map(p.dagen.map((dag) => [dag, blokkenVan(dag, p)]))
  const bereik = uurBereik([...perDag.values()].flat())
  const uren = Array.from({ length: bereik.tot - bereik.van }, (_, i) => bereik.van + i)
  const heleDag = p.notities.filter((n) => !n.van || !n.tot)
  const stijl = { '--pa-uren': uren.length, '--pa-dagen': p.dagen.length } as CSSProperties

  return (
    <div className="pa-agenda" style={stijl}>
      <div className="pa-agenda-rij pa-agenda-kop">
        <span />
        {p.dagen.map((dag) => (
          <strong key={dag} className={dag === p.vandaag ? 'pa-nu-tekst' : undefined}>
            {dagLabel(dag)}
            {feestdagOp(dag) ? <span className="pa-feestdag">{feestdagOp(dag)}</span> : null}
          </strong>
        ))}
      </div>
      {heleDag.length > 0 ? (
        <div className="pa-agenda-rij pa-agenda-heledag">
          <span>Hele dag</span>
          {p.dagen.map((dag) => (
            <div key={dag}>
              {heleDag.filter((n) => n.datum === dag).map((n) => (
                <p key={n.id} className={n.soort === 'geen_afspraken' ? 'pa-blok pa-blok--geen' : 'pa-blok pa-blok--mededeling'}>{n.soort === 'geen_afspraken' ? 'Geen afspraken' : n.tekst}</p>
              ))}
            </div>
          ))}
        </div>
      ) : null}
      <div className="pa-agenda-rij pa-agenda-raster">
        <ol className="pa-agenda-uren" aria-hidden>
          {uren.map((u) => <li key={u}>{String(u).padStart(2, '0')}:00</li>)}
        </ol>
        {p.dagen.map((dag) => {
          const blokken = perDag.get(dag) ?? []
          const plekken = plaats(blokken)
          return (
            <ul key={dag} className={`pa-agenda-dag${dag === p.vandaag ? ' pa-agenda-dag--nu' : ''}${feestdagOp(dag) ? ' pa-agenda-dag--feest' : ''}`} aria-label={dagLabel(dag)}>
              {p.nieuwHref ? <li className="pa-agenda-kliklaag" aria-hidden><AgendaKlik href={p.nieuwHref(dag)} van={bereik.van} tot={bereik.tot} /></li> : null}
              {blokken.map((b) => {
                const plek = plekken.get(b.id) ?? { kolom: 0, kolommen: 1 }
                const pos = positie(b.begin, b.eind, bereik)
                const style = {
                  top: `${pos.boven}%`,
                  height: `${pos.hoogte}%`,
                  left: `${(plek.kolom / plek.kolommen) * 100}%`,
                  width: `calc(${100 / plek.kolommen}% - 3px)`,
                } as CSSProperties
                return (
                  <li key={b.id} className={`pa-blok ${b.klasse}`} style={style} title={`${b.titel}, ${b.begin} tot ${b.eind}${b.sub ? `, ${b.sub}` : ''}`}>
                    {b.href ? <Link className="pa-blok-link" href={b.href} aria-label={`${b.titel}, ${b.begin} tot ${b.eind} wijzigen`} /> : null}
                    <strong>{b.titel}</strong>
                    <span>{b.begin} tot {b.eind}</span>
                    {b.sub ? <small>{b.sub}</small> : null}
                  </li>
                )
              })}
            </ul>
          )
        })}
      </div>
    </div>
  )
}
