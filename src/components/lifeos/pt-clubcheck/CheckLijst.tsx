import Link from 'next/link'
import { CLUB_LABEL } from '@/lib/lifeos/pt-dashboard/clubs'
import { PUNT_LABEL, cijferVan, type ClubCheck, type Punt } from '@/lib/lifeos/pt-dashboard/clubcheck'
import { band, cijferTekst, datumTekst } from './weergave'

// De bezoeken van de maand, nieuwste eerst, met het laagste punt erbij. Puur weergave.

function laagste(c: ClubCheck): string | null {
  const [p, s] = (Object.entries(c.scores) as [Punt, number][]).sort((a, b) => a[1] - b[1])[0] ?? []
  return p && s !== undefined && s < 6 ? `${PUNT_LABEL[p]} ${s}` : null
}

export function CheckLijst({ checks, basis }: { checks: readonly ClubCheck[]; basis: string }) {
  return (
    <ul className="ptd-lijst">
      {checks.map((c) => {
        const cijfer = cijferVan(c)
        const zwak = laagste(c)
        return (
          <li key={c.id} className="ptd-rij">
            <Link href={`${basis}/${c.id}`} className="ccx-rij-link">
              <span className="ptd-naam">{CLUB_LABEL[c.club]} <span className="ptd-zacht">· {datumTekst(c.datum)}</span></span>
              <span className="ccx-rij-rechts">
                {zwak ? <span className="ptd-badge ptd-badge--let-op">{zwak}</span> : null}
                <span className="ccx-cel" data-band={band(cijfer)}>{cijferTekst(cijfer)}</span>
              </span>
            </Link>
          </li>
        )
      })}
    </ul>
  )
}
