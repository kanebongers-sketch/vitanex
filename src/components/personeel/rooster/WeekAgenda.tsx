import type { CSSProperties } from 'react'
import { VESTIGING_LABEL } from '@/lib/personeel/vestigingen'
import { isAfwezig, isOpen, type DagNotitie, type RoosterMedewerker, type WeekDienst } from '@/lib/personeel/rooster'
import { uurBereik } from '@/lib/personeel/tijdlijn'
import { dagLabel } from './WeekRaster'
import type { UrenDienst } from '@/lib/personeel/rooster-opslag'
import { AgendaRaster } from './AgendaRaster'
import type { Blok } from './agenda-blok'
import { feestdagOp } from '@/lib/personeel/feestdagen'

// De week als agenda (pc), zoals het rooster van Someren in Google Agenda:
// per dag een kolom, de uren van boven naar beneden, elke dienst een blok in
// de kleur van de medewerker. Open diensten grijs, "Geen afspraken" koraal,
// mededelingen blauwgrijs; notities zonder tijd staan bovenaan de dag.

interface Props {
  dagen: readonly string[]
  diensten: readonly (WeekDienst & Partial<Pick<UrenDienst, 'uurStatus'>>)[]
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

const VAST = {
  doorgegeven: 'Voor deze dienst zijn al uren doorgegeven. Klik op de dienst om hem toch te wijzigen.',
  verwerkt: 'De uren van deze dienst zijn al verwerkt, daarom ligt de dienst vast.',
}

function blokkenVan(dag: string, p: Props): Blok[] {
  const diensten = p.diensten.filter((d) => d.datum === dag).map((d): Blok => {
    const m = d.medewerkerId ? p.medewerkers.get(d.medewerkerId) : undefined
    const soort = isAfwezig(d) ? 'pa-blok--afwezig' : isOpen(d) ? 'pa-blok--open' : p.jij && d.medewerkerId === p.jij ? 'pa-blok--jij' : ''
    const label = isAfwezig(d) ? (d.uursoort === 'verlof' ? ' (verlof)' : ' (ziek)') : ''
    return {
      id: `d-${d.id}`,
      dag,
      begin: d.begin,
      eind: d.eind,
      titel: isOpen(d) ? 'Open dienst' : `${m?.naam ?? 'Onbekend'}${label}`,
      sub: p.toonVestiging ? VESTIGING_LABEL[d.vestiging] : d.notitie,
      klasse: `${isOpen(d) ? '' : `pa-kleur-${m?.kleur ?? 'zand'}`} ${soort}`,
      href: p.wijzigHref?.(d.id),
      ...(p.wijzigHref ? { dienst: { id: d.id, vestiging: d.vestiging, medewerkerId: d.medewerkerId, notitie: d.notitie } } : {}),
      ...(d.uurStatus === 'doorgegeven' || d.uurStatus === 'verwerkt' ? { vast: VAST[d.uurStatus] } : {}),
    }
  })
  const notities = p.notities.filter((n) => n.datum === dag && n.van && n.tot).map((n): Blok => ({
    id: `n-${n.id}`,
    dag,
    begin: n.van as string,
    eind: n.tot as string,
    titel: n.soort === 'geen_afspraken' ? 'Geen afspraken' : n.tekst,
    sub: n.soort === 'geen_afspraken' && n.tekst !== 'Geen afspraken' ? n.tekst : null,
    klasse: n.soort === 'geen_afspraken' ? 'pa-blok--geen' : 'pa-blok--mededeling',
  }))
  return [...diensten, ...notities]
}

export function WeekAgenda(p: Props) {
  const blokken = p.dagen.flatMap((dag) => blokkenVan(dag, p))
  const bereik = uurBereik(blokken)
  const heleDag = p.notities.filter((n) => !n.van || !n.tot)
  const stijl = { '--pa-uren': bereik.tot - bereik.van, '--pa-dagen': p.dagen.length } as CSSProperties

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
      <AgendaRaster dagen={p.dagen.map((dag) => ({ dag, label: dagLabel(dag), nieuwHref: p.nieuwHref?.(dag) }))} blokken={blokken} bereik={bereik} vandaag={p.vandaag} />
    </div>
  )
}
