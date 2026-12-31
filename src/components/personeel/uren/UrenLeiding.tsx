import type { ReactNode } from 'react'
import { urenTekst } from '@/lib/personeel/rooster'
import type { UrenDienst } from '@/lib/personeel/rooster-opslag'
import { dagDatum } from '@/lib/personeel/tijd'
import { gewerktMin, type UrenStand } from '@/lib/personeel/uren'
import { VESTIGING_LABEL } from '@/lib/personeel/vestigingen'
import { TerugKnop, UrenRegel } from './UrenActies'

// Uren voor de leiding: wie heeft alles doorgegeven, namens iemand invoeren en
// wat er is doorgegeven. Zonder goedkeuren en zonder vergelijking met het rooster
// (besluit Kane 31-12-2026).

type Naam = (id: string | null) => string

/** De tijden om in het formulier te zetten: gewerkt als die er zijn, anders gepland. */
export function formulierDienst(d: UrenDienst) {
  return { id: d.id, begin: d.gewerktBegin ?? d.begin, eind: d.gewerktEind ?? d.eind, pauzeMin: d.pauzeMin, opmerking: d.urenOpmerking }
}

function Klap({ kop, children }: { kop: string; children: ReactNode }) {
  return <details className="pa-klap"><summary>{kop}</summary>{children}</details>
}

export function NogDoorgeven({ diensten, naam, perClub }: { diensten: readonly UrenDienst[]; naam: Naam; perClub: boolean }) {
  if (diensten.length === 0) return null
  return (
    <section className="ptd-sectie" aria-labelledby="pa-nog-kop">
      <div className="ptd-sectiekop"><h2 id="pa-nog-kop">Nog niet doorgegeven</h2><span>{diensten.length} {diensten.length === 1 ? 'dienst' : 'diensten'}</span></div>
      {!perClub ? <p className="ptd-hint">Kies een club om uren namens iemand in te voeren.</p> : (
        <Klap kop="Namens iemand invoeren">
          <ul className="pa-mensen pa-mensen--klein">
            {diensten.map((d) => (
              <li key={d.id} className="pa-uren-regel">
                <div className="pa-mens-tekst">
                  <strong>{naam(d.medewerkerId)} · {dagDatum(d.datum)}</strong>
                  <span>{VESTIGING_LABEL[d.vestiging]}</span>
                </div>
                <UrenRegel d={formulierDienst(d)} knop="Invoeren" />
              </li>
            ))}
          </ul>
        </Klap>
      )}
    </section>
  )
}

function standTekst(s: UrenStand, teLaat: boolean): string {
  return s.gepland === 0 ? 'Compleet' : `${teLaat ? 'Te laat, nog' : 'Nog'} ${s.gepland}`
}

export function StandTabel({ stand, naam, periode, teLaat }: { stand: readonly UrenStand[]; naam: Naam; periode: string; teLaat: boolean }) {
  return (
    <section className="ptd-sectie" aria-labelledby="pa-stand-kop">
      <div className="ptd-sectiekop"><h2 id="pa-stand-kop">Per medewerker</h2><span>{periode}</span></div>
      {stand.length === 0 ? <p className="ptd-hint">Nog geen diensten in deze periode.</p> : (
        <div className="pa-tabel-wrap">
          <table className="pa-weektijden">
            <thead><tr><th scope="col">Medewerker</th><th scope="col">Uren</th><th scope="col">Diensten</th><th scope="col">Stand</th></tr></thead>
            <tbody>
              {stand.map((s) => (
                <tr key={s.medewerkerId}>
                  <th scope="row">{naam(s.medewerkerId)}</th>
                  <td>{urenTekst(s.minuten)}</td>
                  <td>{s.doorgegeven + s.verwerkt} van {s.gepland + s.doorgegeven + s.verwerkt}</td>
                  <td className={s.gepland === 0 ? 'pa-status-af' : teLaat ? 'pa-status-open' : undefined}>{standTekst(s, teLaat)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  )
}

/** Wat er is doorgegeven. Niets hoeft goedgekeurd te worden; verbeteren kan tot het verwerkt is. */
export function DoorgegevenUren({ door, verwerkt, naam, perClub, magTerug, children }: { door: readonly UrenDienst[]; verwerkt: readonly UrenDienst[]; naam: Naam; perClub: boolean; magTerug: boolean; children?: ReactNode }) {
  if (door.length + verwerkt.length === 0) return null
  const regel = (d: UrenDienst) => (
    <div className="pa-mens-tekst">
      <strong>{naam(d.medewerkerId)} · {dagDatum(d.datum)}</strong>
      <span>{d.gewerktBegin ?? d.begin} tot {d.gewerktEind ?? d.eind}{d.pauzeMin ? `, ${d.pauzeMin} min pauze` : ''} · {urenTekst(gewerktMin(d))} uur</span>
      <small>{VESTIGING_LABEL[d.vestiging]}{d.urenOpmerking ? ` · ${d.urenOpmerking}` : ''}</small>
    </div>
  )
  return (
    <section className="ptd-sectie" aria-labelledby="pa-door-kop">
      <div className="ptd-sectiekop"><h2 id="pa-door-kop">Doorgegeven uren</h2><span>{door.length} doorgegeven, {verwerkt.length} verwerkt</span></div>
      {children}
      {door.length > 0 ? (
        <Klap kop={`Doorgegeven diensten (${door.length})`}>
          <ul className="pa-mensen pa-mensen--klein">
            {door.map((d) => (
              <li key={d.id} className="pa-uren-regel">
                {regel(d)}
                {perClub ? <Klap kop="Verbeteren"><UrenRegel d={formulierDienst(d)} knop="Opslaan" /></Klap> : null}
              </li>
            ))}
          </ul>
        </Klap>
      ) : null}
      {verwerkt.length > 0 ? (
        <Klap kop={`Verwerkte diensten (${verwerkt.length})`}>
          <ul className="pa-mensen pa-mensen--klein">
            {verwerkt.map((d) => <li key={d.id} className="pa-mens">{regel(d)}{magTerug ? <TerugKnop id={d.id} label="Terugzetten" /> : null}</li>)}
          </ul>
        </Klap>
      ) : null}
    </section>
  )
}
