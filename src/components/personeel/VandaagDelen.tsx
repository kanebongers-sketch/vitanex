import Link from 'next/link'
import type { ReactNode } from 'react'
import { ArrowRight } from 'lucide-react'
import type { DagNotitie, WeekDienst } from '@/lib/personeel/rooster'
import type { Medewerker } from '@/lib/personeel/rooster-opslag'
import { appPad } from '@/lib/personeel/paden'
import type { TellerStanden } from '@/lib/personeel/taken'
import { dagLang } from '@/lib/personeel/taken-weergave'
import { VESTIGINGEN, VESTIGING_LABEL, isPremium, type Vestiging } from '@/lib/personeel/vestigingen'
import { TaakTellers } from './taken/TaakTellers'

// De blokken van Vandaag. Puur weergave; welke blokken een laag ziet en in
// welke volgorde beslist de pagina.

export interface Stand {
  werk: WeekDienst[]
  open: number
  tellers: TellerStanden
  afsluit: { klaar: number; totaal: number }
}

const tijden = (d: WeekDienst) => `${d.begin} tot ${d.eind}`

interface EigenDienstProps {
  /** De eigen diensten vanaf vandaag, op volgorde; wat al voorbij is hoort er niet bij. */
  diensten: readonly WeekDienst[]
  vandaag: string
  vestiging: Vestiging
  /** Alleen bij "Bekijk als": wiens dienst dit is. */
  voorbeeld: string | null
}

export function EigenDienst({ diensten, vandaag, vestiging, voorbeeld }: EigenDienstProps) {
  const [eerste, ...rest] = diensten
  const nu = eerste?.datum === vandaag
  return (
    <section className="pa-paneel pa-eigen" aria-labelledby="pa-vandaag-dienst">
      <h2 id="pa-vandaag-dienst">{!eerste ? 'Jouw dienst' : nu ? 'Je werkt vandaag' : 'Je volgende dienst'}</h2>
      {eerste ? (
        <>
          <p className="pa-groot">{tijden(eerste)}</p>
          <p className="pa-eigen-waar">{nu ? '' : `${dagLang(eerste.datum)} · `}{VESTIGING_LABEL[eerste.vestiging]}{eerste.notitie ? ` · ${eerste.notitie}` : ''}</p>
        </>
      ) : <p>Voor de komende twee weken staat er geen volgende dienst voor je in het rooster. Zodra je clubmanager je inplant, zie je het hier.</p>}
      {rest[0] ? <p className="ptd-hint">Daarna {rest[0].datum === vandaag ? 'vandaag' : dagLang(rest[0].datum)}, {tijden(rest[0])}{rest[0].vestiging === vestiging ? '' : ` in ${VESTIGING_LABEL[rest[0].vestiging]}`}.</p> : null}
      {voorbeeld ? <p className="ptd-hint">Voorbeeld: het rooster van {voorbeeld}.</p> : null}
      <Link className="ptd-knop" href={appPad('rooster', vestiging)}>Naar je rooster <ArrowRight aria-hidden size={16} /></Link>
    </section>
  )
}

export function TakenPaneel({ stand, vestiging }: { stand: Stand; vestiging: Vestiging }) {
  const { tellers, afsluit } = stand
  const totaal = tellers.dagelijks.totaal + tellers.poets.totaal
  return (
    <section className="pa-paneel" aria-labelledby="pa-vandaag-taken">
      <h2 id="pa-vandaag-taken">Taken</h2>
      {totaal > 0 ? <TaakTellers standen={tellers} /> : <p>Er staan vandaag geen verplichte taken op de lijst.</p>}
      {afsluit.totaal > 0 ? <p>Afsluitronde: {afsluit.klaar} van {afsluit.totaal}.</p> : null}
      <Link className="ptd-knop ptd-knop--primair" href={appPad('taken', vestiging)}>Naar de takenlijst <ArrowRight aria-hidden size={16} /></Link>
    </section>
  )
}

interface WieWerktProps { stand: Stand; mensen: ReadonlyMap<string, Medewerker>; vestiging: Vestiging }

export function WieWerkt({ stand, mensen, vestiging }: WieWerktProps) {
  return (
    <section className="pa-paneel" aria-labelledby="pa-vandaag-wie">
      <h2 id="pa-vandaag-wie">Wie werkt er</h2>
      {stand.werk.length === 0 ? <p>Er is vandaag nog niemand ingepland. Diensten uit het rooster komen hier vanzelf te staan.</p> : (
        <ul className="pa-mensen pa-mensen--klein">
          {stand.werk.map((d) => {
            const m = d.medewerkerId ? mensen.get(d.medewerkerId) : undefined
            return (
              <li key={d.id} className={`pa-mens pa-kleur-${m?.kleur ?? 'zand'}`}>
                <span className="pa-mens-stip" aria-hidden />
                <div className="pa-mens-tekst"><strong>{m?.naam ?? 'Onbekend'}</strong><span>{tijden(d)}</span></div>
              </li>
            )
          })}
        </ul>
      )}
      {stand.open > 0 ? <p className="pa-status-open">Vandaag {stand.open === 1 ? 'is nog 1 dienst' : `zijn nog ${stand.open} diensten`} open.</p> : null}
      <Link className="ptd-knop" href={appPad('rooster', vestiging)}>Naar het rooster <ArrowRight aria-hidden size={16} /></Link>
    </section>
  )
}

export function Mededelingen({ lijst, metClub }: { lijst: readonly DagNotitie[]; metClub: boolean }): ReactNode {
  if (lijst.length === 0) return null
  return (
    <section className="pa-mededelingen" aria-labelledby="pa-vandaag-med">
      <h2 id="pa-vandaag-med">Mededelingen</h2>
      {lijst.map((n) => (
        <p key={n.id}>{metClub ? <strong>{VESTIGING_LABEL[n.vestiging]}: </strong> : null}{n.van ? <span className="pa-zacht">{n.van}{n.tot ? ` tot ${n.tot}` : ''} </span> : null}{n.tekst}</p>
      ))}
    </section>
  )
}

export function PerVestiging({ standVan, ziekIn }: { standVan: (v: Vestiging) => Stand; ziekIn: (v: Vestiging) => number }) {
  return (
    <section className="ptd-sectie" aria-labelledby="pa-vandaag-vest">
      <div className="ptd-sectiekop"><h2 id="pa-vandaag-vest">Per vestiging</h2><span>kies een club</span></div>
      <ul className="pa-vest-kaarten">
        {VESTIGINGEN.map((v) => {
          const s = standVan(v)
          const ziek = ziekIn(v)
          return (
            <li key={v}>
              <Link href={appPad(null, v)} className={`pa-vest-kaart${isPremium(v) ? ' is-premium' : ''}`}>
                <span className="pa-vest-soort">{isPremium(v) ? 'Premium' : 'Basic'}</span>
                <strong>{VESTIGING_LABEL[v]}</strong>
                {s.tellers.dagelijks.totaal + s.tellers.poets.totaal > 0 ? <TaakTellers standen={s.tellers} klein /> : <span className="pa-vest-vandaag">Geen verplichte taken vandaag</span>}
                <span className="pa-vest-cijfers">
                  <span>{s.werk.length} aan het werk</span>
                  {s.open > 0 ? <span className="pa-status-open">{s.open} open</span> : null}
                  {ziek > 0 ? <span className="pa-status-open">{ziek} ziek</span> : null}
                </span>
              </Link>
            </li>
          )
        })}
      </ul>
    </section>
  )
}
