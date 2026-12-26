import Link from 'next/link'
import { CalendarX2, UserPlus } from 'lucide-react'
import { dagKort } from '@/lib/lifeos/pt-dashboard/datum'
import { FOUT_LABEL, TITEL_VORM, aantalKlanten, urenTekst, type FouteAfspraak, type NieuweKlant, type UrenAfspraak, type UrenVanPt as Uren } from '@/lib/lifeos/pt-uren/uren'
import { Tegel } from '@/components/lifeos/pt-dashboard/Tegel'

// De uren van een PT'er in een periode: tegels, wat nog niet meetelt, klanten die
// nog niet in de app staan en alle afspraken. Puur weergave; geen bedragen.

interface Props {
  uren: Uren
  nieuweKlanten: readonly NieuweKlant[]
  /** Alleen de PT'er zelf: een knop om een klant uit de agenda toe te voegen. */
  toevoegenVia?: string
  /** "je" voor de PT'er zelf, anders de naam. */
  eigen: boolean
}

function Tijd({ van, tot }: { van: string | null; tot: string | null }) {
  return <>{van && tot ? `${van}-${tot}` : 'hele dag'}</>
}

export function UrenVanPt({ uren, nieuweKlanten, toevoegenVia, eigen }: Props) {
  const pt = uren.afspraken.filter((a) => a.soort === 'pt').length
  return (
    <>
      <div className="ptd-tegels">
        <Tegel getal={urenTekst(uren.ptMinuten)} label="PT-uren" uitleg="Personal Training in deze periode" accent />
        <Tegel getal={String(pt)} label="Afspraken" uitleg={`${aantalKlanten(uren)} ${aantalKlanten(uren) === 1 ? 'klant' : 'klanten'}`} />
        {uren.fotoshootMinuten > 0 ? <Tegel getal={urenTekst(uren.fotoshootMinuten)} label="Fotoshoot" uitleg="apart, telt niet als PT-uur" /> : null}
        <Tegel getal={String(uren.teVerbeteren.length)} label="Tellen nog niet mee" uitleg="titel aanpassen in de agenda" />
      </div>

      {uren.teVerbeteren.length > 0 ? <TeVerbeteren lijst={uren.teVerbeteren} eigen={eigen} /> : null}
      <AndereTitels afspraken={uren.afspraken} eigen={eigen} />

      {nieuweKlanten.length > 0 ? (
        <section className="ptd-sectie" aria-labelledby="uren-nieuw-kop">
          <div className="ptd-sectiekop">
            <h2 id="uren-nieuw-kop">Nog niet in de app</h2>
            <span>{nieuweKlanten.length} uit de agenda</span>
          </div>
          <p className="ptd-tekst ptd-kort">{eigen ? 'Deze klanten staan in je agenda maar niet bij je klanten. Voeg ze toe met hun abonnement.' : 'Staan in de agenda maar niet bij de klanten in de app.'}</p>
          <ul className="ptd-lijst">
            {nieuweKlanten.map((k) => (
              <li key={k.naam} className="ptd-rij uren-nieuw">
                <span className="ptd-naam">{k.naam}</span>
                <span className="ptd-zacht">{k.locatie} · {k.afspraken} {k.afspraken === 1 ? 'afspraak' : 'afspraken'}</span>
                {toevoegenVia ? (
                  <Link className="ptd-knop ptd-knop--klein" href={`${toevoegenVia}?nieuw=1&naam=${encodeURIComponent(k.naam)}${k.club ? `&club=${k.club}` : ''}`}>
                    <UserPlus size={14} aria-hidden /> Toevoegen
                  </Link>
                ) : null}
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <section className="ptd-sectie" aria-labelledby="uren-lijst-kop">
        <div className="ptd-sectiekop">
          <h2 id="uren-lijst-kop">Afspraken</h2>
          <span>uit de agenda Fit Factory Personal Training</span>
        </div>
        {uren.afspraken.length === 0 ? (
          <p className="ptd-leeg">{eigen ? 'Nog geen afspraken in deze periode met de juiste titel.' : 'Geen afspraken met de juiste titel in deze periode.'}</p>
        ) : (
          <div className="ptd-scroll">
            <table className="ptd-tabel">
              <thead>
                <tr><th scope="col">Datum</th><th scope="col">Tijd</th><th scope="col">Klant</th><th scope="col">Locatie</th><th scope="col">Duur</th><th scope="col"><span className="sr-only">Soort</span></th></tr>
              </thead>
              <tbody>
                {uren.afspraken.map((a) => (
                  <tr key={a.id}>
                    <th scope="row">{dagKort(a.datum)}</th>
                    <td><Tijd van={a.van} tot={a.tot} /></td>
                    <td>{a.klant}</td>
                    <td>{a.locatie || <span className="ptd-zacht">onbekend</span>}</td>
                    <td>{urenTekst(a.minuten)}</td>
                    <td>{a.soort === 'telt_niet' ? <span className="ptd-badge">Telt niet</span> : a.soort === 'fotoshoot' ? <span className="ptd-badge">Fotoshoot</span> : null}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr><td colSpan={4}>Totaal PT-uren</td><td colSpan={2}>{urenTekst(uren.ptMinuten)}</td></tr>
              </tfoot>
            </table>
          </div>
        )}
      </section>
    </>
  )
}

export function TeVerbeteren({ lijst, eigen, titel = 'Tellen nog niet mee' }: { lijst: readonly FouteAfspraak[]; eigen: boolean; titel?: string }) {
  return (
    <section className="ptd-sectie" aria-labelledby={`uren-fout-${titel.length}`}>
      <div className="ptd-sectiekop">
        <h2 id={`uren-fout-${titel.length}`}>{titel}</h2>
        <span>{lijst.length}</span>
      </div>
      <p className="ptd-tekst ptd-kort">
        {eigen ? 'Pas de titel aan in Google Agenda, dan tellen ze vanzelf mee:' : 'De titel moet zijn:'} <strong>{TITEL_VORM}</strong>
      </p>
      <ul className="ptd-lijst">
        {lijst.map((f) => (
          <li key={f.id} className="ptd-rij uren-fout">
            <div className="ptd-rij-kop">
              <span className="ptd-naam">{f.titel}</span>
              <span className="ptd-badge ptd-badge--let-op"><CalendarX2 size={13} aria-hidden /> {FOUT_LABEL[f.reden]}</span>
            </div>
            <span className="ptd-zacht">{dagKort(f.datum)} · <Tijd van={f.van} tot={f.tot} /></span>
            {f.voorstel ? <span className="uren-voorstel">Zo telt hij mee: <strong>{f.voorstel}</strong></span> : null}
          </li>
        ))}
      </ul>
    </section>
  )
}


/** Afspraken die meetellen maar een andere titel hebben: zo leert iedereen de vaste vorm. */
function AndereTitels({ afspraken, eigen }: { afspraken: readonly UrenAfspraak[]; eigen: boolean }) {
  const anders = afspraken.filter((a): a is UrenAfspraak & { voorstel: string } => a.voorstel !== null)
  if (anders.length === 0) return null
  return (
    <details className="ptd-sectie uren-anders">
      <summary>
        <span className="ptd-naam">Andere titel, telt wel mee</span>
        <span className="ptd-zacht">{anders.length} {anders.length === 1 ? 'afspraak' : 'afspraken'}</span>
      </summary>
      <p className="ptd-tekst ptd-kort">
        {eigen ? 'Deze tellen mee. Zet ze voortaan zo in de agenda, dan klopt alles meteen:' : 'Tellen mee; de titel hoort zo:'} <strong>{TITEL_VORM}</strong>
      </p>
      <ul className="ptd-lijst">
        {anders.map((a) => (
          <li key={a.id} className="ptd-rij uren-fout">
            <span className="ptd-zacht">{dagKort(a.datum)} · <Tijd van={a.van} tot={a.tot} /></span>
            <span className="uren-voorstel"><strong>{a.voorstel}</strong></span>
          </li>
        ))}
      </ul>
    </details>
  )
}
