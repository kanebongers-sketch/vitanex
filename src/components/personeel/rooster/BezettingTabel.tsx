import Link from 'next/link'
import { VESTIGING_LABEL, type Vestiging } from '@/lib/personeel/vestigingen'
import type { BezettingCel } from '@/lib/personeel/rooster'
import { dagLabel } from './WeekRaster'

// Regio-overzicht: de 8 vestigingen tegen de 7 dagen. Per vak het aantal
// ingeplande diensten; open diensten erbij in koraal. Klik op een vestiging
// voor de week van die club.

interface Props {
  dagen: readonly string[]
  rijen: ReadonlyMap<Vestiging, BezettingCel[]>
  vandaag: string
  hrefVestiging: (v: Vestiging) => string
}

export function BezettingTabel({ dagen, rijen, vandaag, hrefVestiging }: Props) {
  return (
    <div className="pa-tabelrand">
      <table className="ptd-tabel pa-bezetting">
        <caption className="sr-only">Diensten per vestiging en dag</caption>
        <thead>
          <tr>
            <th scope="col">Vestiging</th>
            {dagen.map((d) => (
              <th key={d} scope="col" className={d === vandaag ? 'pa-nu' : undefined}>{dagLabel(d)}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {[...rijen].map(([v, cellen]) => (
            <tr key={v}>
              <th scope="row"><Link href={hrefVestiging(v)}>{VESTIGING_LABEL[v]}</Link></th>
              {cellen.map((c, i) => (
                <td key={dagen[i]} className={dagen[i] === vandaag ? 'pa-nu' : undefined}>
                  <span className={c.diensten === 0 ? 'pa-nul' : undefined}>{c.diensten}</span>
                  {c.open > 0 ? <span className="pa-open">{c.open} open</span> : null}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
