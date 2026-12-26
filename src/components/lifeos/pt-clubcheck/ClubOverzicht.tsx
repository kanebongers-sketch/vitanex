import { CLUB_LABEL } from '@/lib/lifeos/pt-dashboard/clubs'
import { maandKort, type ClubStand } from '@/lib/lifeos/pt-dashboard/clubcheck'
import { band, cijferTekst, datumTekst, geledenTekst } from './weergave'

// Per club: wanneer was je er, welk cijfer deze maand, beter of slechter dan
// vorige maand, hoe vaak en het verloop over de laatste maanden. Puur weergave.

export function ClubOverzicht({ clubs, trendMaanden }: { clubs: readonly ClubStand[]; trendMaanden: readonly string[] }) {
  return (
    <div className="ptd-scroll">
      <table className="ptd-tabel ccx-tabel">
        <thead>
          <tr>
            <th scope="col">Club</th>
            <th scope="col">Cijfer</th>
            <th scope="col">Vorige maand</th>
            <th scope="col">Bezoeken</th>
            <th scope="col">Laatste bezoek</th>
            <th scope="col">Verloop {maandKort(trendMaanden[0])} tot {maandKort(trendMaanden[trendMaanden.length - 1])}</th>
          </tr>
        </thead>
        <tbody>
          {clubs.map((c) => (
            <tr key={c.club}>
              <th scope="row">{CLUB_LABEL[c.club]}</th>
              <td><span className="ccx-cel" data-band={band(c.cijferMaand)}>{cijferTekst(c.cijferMaand)}</span></td>
              <td><Verschil nu={c.cijferMaand} vorig={c.cijferVorigeMaand} /></td>
              <td>{c.bezoekenMaand}</td>
              <td>{c.laatste ? <>{datumTekst(c.laatste.datum)} <span className="ptd-zacht">· {geledenTekst(c.laatste.dagenGeleden)}</span></> : <span className="ptd-zacht">nog niet bezocht</span>}</td>
              <td><Verloop reeks={c.trend} maanden={trendMaanden} club={CLUB_LABEL[c.club]} /></td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

function Verschil({ nu, vorig }: { nu: number | null; vorig: number | null }) {
  if (vorig === null) return <span className="ptd-zacht">–</span>
  if (nu === null) return <span className="ptd-zacht">{cijferTekst(vorig)}</span>
  const d = Math.round((nu - vorig) * 10) / 10
  const tekst = d === 0 ? 'gelijk' : `${d > 0 ? '+' : '−'}${cijferTekst(Math.abs(d))}`
  return <span className="ccx-verschil" data-richting={d > 0 ? 'op' : d < 0 ? 'neer' : undefined}>{cijferTekst(vorig)} <span>({tekst})</span></span>
}

const B = 96
const H = 26

/** Cijfer per maand als kleine lijn (1 tot 10); de waarden staan ook in de titel voor screenreaders. */
function Verloop({ reeks, maanden, club }: { reeks: readonly (number | null)[]; maanden: readonly string[]; club: string }) {
  if (reeks.every((r) => r === null)) return <span className="ptd-zacht">–</span>
  const x = (i: number) => (reeks.length === 1 ? B / 2 : (i / (reeks.length - 1)) * (B - 6) + 3)
  const y = (v: number) => H - 3 - ((v - 1) / 9) * (H - 6)
  const punten = reeks.flatMap((v, i) => (v === null ? [] : [{ x: x(i), y: y(v) }]))
  const titel = `${club}: ` + maanden.map((m, i) => `${maandKort(m)} ${cijferTekst(reeks[i])}`).join(', ')
  return (
    <svg className="ccx-verloop" viewBox={`0 0 ${B} ${H}`} width={B} height={H} role="img" aria-label={titel}>
      <title>{titel}</title>
      <line x1="0" x2={B} y1={y(6)} y2={y(6)} className="ccx-verloop-grens" />
      {punten.length > 1 ? <polyline points={punten.map((p) => `${p.x},${p.y}`).join(' ')} className="ccx-verloop-lijn" /> : null}
      {punten.map((p, i) => <circle key={i} cx={p.x} cy={p.y} r="2.4" className="ccx-verloop-punt" />)}
    </svg>
  )
}
