import type { ReactNode } from 'react'
import { urenTekst } from '@/lib/personeel/rooster'
import type { UrenDienst } from '@/lib/personeel/rooster-opslag'
import { dagDatum } from '@/lib/personeel/tijd'
import { gewerktMin, teruggestuurd, type UrenStand } from '@/lib/personeel/uren'
import { VESTIGING_LABEL } from '@/lib/personeel/vestigingen'
import { GoedkeurKnop, TerugKnop, TerugstuurFormulier, UrenRegel } from './UrenActies'

// Uren voor de leiding: goedkeuren, corrigeren of terugsturen, namens iemand
// invoeren, de stand per medewerker en goedgekeurde uren terugzetten.

type Naam = (id: string | null) => string

/** De tijden om in het formulier te zetten: gewerkt als die er zijn, anders gepland. */
export function formulierDienst(d: UrenDienst) {
  // De reden van terugsturen is geen opmerking van de medewerker.
  return { id: d.id, begin: d.gewerktBegin ?? d.begin, eind: d.gewerktEind ?? d.eind, pauzeMin: d.pauzeMin, opmerking: teruggestuurd(d) ? null : d.urenOpmerking }
}

function Klap({ kop, children }: { kop: string; children: ReactNode }) {
  return <details className="pa-klap"><summary>{kop}</summary>{children}</details>
}

export function Goedkeuren({ wachten, naam, waar }: { wachten: readonly UrenDienst[]; naam: Naam; waar: string }) {
  return (
    <section className="ptd-sectie" aria-labelledby="pa-wacht-kop">
      <div className="ptd-sectiekop"><h2 id="pa-wacht-kop">Goedkeuren</h2><span>{waar}</span></div>
      {wachten.length === 0 ? <p className="ptd-hint">Niets dat op goedkeuring wacht. Doorgegeven uren komen hier vanzelf te staan.</p> : (
        <>
          {wachten.length > 1 ? <GoedkeurKnop ids={wachten.map((d) => d.id)} label={`Alles goedkeuren (${wachten.length})`} /> : null}
          <ul className="pa-mensen pa-mensen--klein">
            {wachten.map((d) => (
              <li key={d.id} className="pa-uren-regel">
                <div>
                  <div className="pa-mens-tekst">
                    <strong>{naam(d.medewerkerId)} · {dagDatum(d.datum)}</strong>
                    <span>{d.gewerktBegin} tot {d.gewerktEind}{d.pauzeMin ? `, ${d.pauzeMin} min pauze` : ''} · {urenTekst(gewerktMin(d))} uur</span>
                    <small>{VESTIGING_LABEL[d.vestiging]}, gepland {d.begin} tot {d.eind}{d.urenOpmerking ? ` · ${d.urenOpmerking}` : ''}</small>
                  </div>
                  <GoedkeurKnop ids={[d.id]} label="Goedkeuren" />
                </div>
                <div className="pa-klappen">
                  <Klap kop="Corrigeren"><UrenRegel d={formulierDienst(d)} knop="Correctie opslaan" /></Klap>
                  <Klap kop="Terugsturen"><TerugstuurFormulier id={d.id} /></Klap>
                </div>
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  )
}

export function NogDoorgeven({ diensten, naam, perClub }: { diensten: readonly UrenDienst[]; naam: Naam; perClub: boolean }) {
  if (diensten.length === 0) return null
  return (
    <section className="ptd-sectie" aria-labelledby="pa-nog-kop">
      <div className="ptd-sectiekop"><h2 id="pa-nog-kop">Nog niet doorgegeven</h2><span>{diensten.length} {diensten.length === 1 ? 'voorbije dienst' : 'voorbije diensten'}</span></div>
      {!perClub ? <p className="ptd-hint">Kies een club om uren namens iemand in te voeren.</p> : (
        <Klap kop="Namens iemand invoeren">
          <ul className="pa-mensen pa-mensen--klein">
            {diensten.map((d) => (
              <li key={d.id} className="pa-uren-regel">
                <div className="pa-mens-tekst">
                  <strong>{naam(d.medewerkerId)} · {dagDatum(d.datum)}</strong>
                  <span>gepland {d.begin} tot {d.eind}</span>
                  {teruggestuurd(d) ? <small>Teruggestuurd: {teruggestuurd(d)}</small> : null}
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

export function StandTabel({ stand, naam, periode }: { stand: readonly UrenStand[]; naam: Naam; periode: string }) {
  return (
    <section className="ptd-sectie" aria-labelledby="pa-stand-kop">
      <div className="ptd-sectiekop"><h2 id="pa-stand-kop">Per medewerker</h2><span>{periode}</span></div>
      {stand.length === 0 ? <p className="ptd-hint">Nog geen ingeplande diensten in deze periode. Uren komen uit het rooster.</p> : (
        <div className="pa-tabel-wrap">
          <table className="pa-weektijden">
            <thead><tr><th scope="col">Medewerker</th><th scope="col">Uren</th><th scope="col">Nog doorgeven</th><th scope="col">Wacht</th><th scope="col">Goedgekeurd</th><th scope="col">Verwerkt</th></tr></thead>
            <tbody>
              {stand.map((s) => (
                <tr key={s.medewerkerId}>
                  <th scope="row">{naam(s.medewerkerId)}</th>
                  <td>{urenTekst(s.minuten)}</td>
                  <td className={s.teLaat > 0 ? 'pa-status-open' : undefined}>{s.gepland}{s.teLaat > 0 ? ` (${s.teLaat} te laat)` : ''}</td>
                  <td>{s.doorgegeven}</td><td>{s.goedgekeurd}</td><td>{s.verwerkt}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  )
}

export function VasteUren({ goed, verwerkt, naam, magVerwerkt, children }: { goed: readonly UrenDienst[]; verwerkt: readonly UrenDienst[]; naam: Naam; magVerwerkt: boolean; children?: ReactNode }) {
  if (goed.length + verwerkt.length === 0) return null
  const lijst = (diensten: readonly UrenDienst[], label: string | null) => (
    <ul className="pa-mensen pa-mensen--klein">
      {diensten.map((d) => (
        <li key={d.id} className="pa-mens">
          <div className="pa-mens-tekst"><strong>{naam(d.medewerkerId)} · {dagDatum(d.datum)}</strong><span>{urenTekst(gewerktMin(d))} uur · goedgekeurd door {d.goedgekeurdDoor ?? 'onbekend'}</span></div>
          {label ? <TerugKnop id={d.id} label={label} /> : null}
        </li>
      ))}
    </ul>
  )
  return (
    <section className="ptd-sectie" aria-labelledby="pa-goed-kop">
      <div className="ptd-sectiekop"><h2 id="pa-goed-kop">Goedgekeurd</h2><span>{goed.length} goedgekeurd, {verwerkt.length} verwerkt</span></div>
      {children}
      {goed.length > 0 ? <Klap kop={`Goedgekeurde diensten (${goed.length})`}>{lijst(goed, 'Goedkeuring terugdraaien')}</Klap> : null}
      {verwerkt.length > 0 ? <Klap kop={`Verwerkte diensten (${verwerkt.length})`}>{lijst(verwerkt, magVerwerkt ? 'Terug naar goedgekeurd' : null)}</Klap> : null}
    </section>
  )
}
