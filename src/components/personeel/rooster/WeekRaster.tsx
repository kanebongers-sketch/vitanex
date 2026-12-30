import { feestdagOp } from '@/lib/personeel/feestdagen'
import { VESTIGING_LABEL } from '@/lib/personeel/vestigingen'
import { isAfwezig, isOpen, type DagNotitie, type RoosterMedewerker, type WeekDienst } from '@/lib/personeel/rooster'

// De week als lijst per dag (telefoon; op de pc de agenda): per dag de diensten
// op begintijd. Open diensten en ziek of verlof vallen op; vandaag krijgt een rand.

interface Props {
  dagen: readonly string[]
  perDag: ReadonlyMap<string, WeekDienst[]>
  notities?: readonly DagNotitie[]
  medewerkers: ReadonlyMap<string, RoosterMedewerker>
  vandaag: string
  toonVestiging: boolean
  /** Trainer: zijn eigen diensten uitlichten. */
  jij?: string | null
}

const DAG = new Intl.DateTimeFormat('nl-NL', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' })

export function dagLabel(datum: string): string {
  return DAG.format(new Date(`${datum}T12:00:00Z`))
}

export function WeekRaster({ dagen, perDag, notities = [], medewerkers, vandaag, toonVestiging, jij = null }: Props) {
  return (
    <ol className="pa-week">
      {dagen.map((dag) => {
        const lijst = perDag.get(dag) ?? []
        return (
          <li key={dag} className={dag === vandaag ? 'pa-dag pa-dag--vandaag' : 'pa-dag'}>
            <h3>
              {dag === vandaag ? `Vandaag, ${dagLabel(dag)}` : dagLabel(dag)}
              {feestdagOp(dag) ? <span className="pa-feestdag">{feestdagOp(dag)}</span> : null}
            </h3>
            {notities.filter((n) => n.datum === dag).map((n) => (
              <p key={n.id} className={n.soort === 'geen_afspraken' ? 'pa-rooster-notitie pa-rooster-notitie--geen' : 'pa-rooster-notitie'}>
                {n.van && n.tot ? `${n.van} tot ${n.tot}: ` : ''}{n.soort === 'geen_afspraken' ? 'Geen afspraken' : n.tekst}
              </p>
            ))}
            {lijst.length === 0 ? <p className="pa-dag-leeg">Geen diensten</p> : null}
            <ul>
              {lijst.map((d) => {
                const m = d.medewerkerId ? medewerkers.get(d.medewerkerId) : undefined
                const soort = isAfwezig(d) ? 'pa-dienst--afwezig' : isOpen(d) ? 'pa-dienst--open' : jij && d.medewerkerId === jij ? 'pa-dienst--jij' : ''
                return (
                  <li key={d.id} className={`pa-dienst ${isOpen(d) ? '' : `pa-kleur-${m?.kleur ?? 'zand'}`} ${soort}`}>
                    <span className="pa-dienst-tijd">{d.begin} tot {d.eind}</span>
                    <strong>{isOpen(d) ? 'Open dienst' : (m?.naam ?? 'Onbekend')}</strong>
                    {isAfwezig(d) ? <span className="pa-dienst-label">{d.uursoort === 'verlof' ? 'Verlof' : 'Ziek'}</span> : null}
                    {toonVestiging ? <small>{VESTIGING_LABEL[d.vestiging]}</small> : null}
                  </li>
                )
              })}
            </ul>
          </li>
        )
      })}
    </ol>
  )
}
