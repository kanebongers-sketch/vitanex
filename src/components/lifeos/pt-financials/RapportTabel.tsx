import { euro, procent } from '@/lib/lifeos/pt-financials/geld'
import type { Cel, Werkblad } from '@/lib/lifeos/pt-financials/xlsx-schrijver'

// Een werkblad van de rapportage als tabel. Dezelfde gegevens gaan naar Excel,
// dus wat hier staat staat ook in de export. De filterregels onderaan het
// werkblad laten we op het scherm weg: die staan al in de filterbalk.

function tekst(c: Cel): string {
  if (c === null) return ''
  if (typeof c === 'string') return c
  if (typeof c === 'number') return c.toLocaleString('nl-NL')
  if ('kop' in c) return c.kop
  if ('euro' in c) return euro(c.euro)
  return procent(c.pct)
}

const isGetal = (c: Cel) => typeof c === 'number' || (c !== null && typeof c === 'object' && ('euro' in c || 'pct' in c))
const negatief = (c: Cel) => c !== null && typeof c === 'object' && 'euro' in c && c.euro < 0

export function RapportTabel({ blad }: { blad: Werkblad }) {
  const [kop, ...rest] = blad.rijen
  const eind = rest.findIndex((r) => r.length === 0)
  const rijen = eind === -1 ? rest : rest.slice(0, eind)
  return (
    <div className="ptd-scroll">
      <table className="ptd-tabel finx-tabel">
        <caption className="sr-only">{blad.naam}</caption>
        <thead>
          <tr>{kop.map((c, i) => <th key={i} scope="col" data-getal={i > 0 && rijen.some((r) => isGetal(r[i] ?? null)) ? '' : undefined}>{tekst(c)}</th>)}</tr>
        </thead>
        <tbody>
          {rijen.length === 0 ? (
            <tr><td colSpan={kop.length} className="ptd-leeg">Geen gegevens in deze periode.</td></tr>
          ) : rijen.map((r, i) => (
            <tr key={i}>
              {kop.map((_, k) => {
                const c = r[k] ?? null
                return k === 0 ? <th key={k} scope="row">{tekst(c)}</th> : <td key={k} data-getal={isGetal(c) ? '' : undefined} data-negatief={negatief(c) || undefined}>{tekst(c)}</td>
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
