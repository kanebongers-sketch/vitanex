import { CLUB_LABEL } from '@/lib/lifeos/pt-dashboard/clubs'
import { PUNTEN, type ClubStand, type Punt } from '@/lib/lifeos/pt-dashboard/clubcheck'
import { band, cijferTekst } from './weergave'

// Clubs tegen de 8 punten: per vak het gemiddelde van de maand. Kleur helpt
// zoeken (hoog, midden, onder de 6), het getal staat er altijd bij.

export function PuntenTabel({ clubs, totaal }: { clubs: readonly ClubStand[]; totaal: Partial<Record<Punt, number>> }) {
  const bezocht = clubs.filter((c) => c.bezoekenMaand > 0)
  return (
    <div className="ptd-scroll">
      <table className="ptd-tabel ccx-tabel ccx-heat">
        <thead>
          <tr>
            <th scope="col">Club</th>
            {PUNTEN.map((p) => <th key={p.sleutel} scope="col">{p.label}</th>)}
          </tr>
        </thead>
        <tbody>
          {bezocht.map((c) => (
            <tr key={c.club}>
              <th scope="row">{CLUB_LABEL[c.club]}</th>
              {PUNTEN.map((p) => <td key={p.sleutel}><span className="ccx-cel" data-band={band(c.punten[p.sleutel])}>{cijferTekst(c.punten[p.sleutel])}</span></td>)}
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr>
            <th scope="row">Alle clubs</th>
            {PUNTEN.map((p) => <td key={p.sleutel}><span className="ccx-cel" data-band={band(totaal[p.sleutel])}>{cijferTekst(totaal[p.sleutel])}</span></td>)}
          </tr>
        </tfoot>
      </table>
    </div>
  )
}
