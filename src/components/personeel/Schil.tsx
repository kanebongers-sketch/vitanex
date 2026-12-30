import Link from 'next/link'
import type { ReactNode } from 'react'
import { zichtbareVestigingen } from '@/lib/personeel/afscherming'
import { menuClub } from '@/lib/personeel/club-keuze'
import { ONDERDEEL, onderdelenVan, type Onderdeel } from '@/lib/personeel/lagen'
import type { Plek } from '@/lib/personeel/notities'
import { appPad, isPerClub } from '@/lib/personeel/paden'
import type { Toegang } from '@/lib/personeel/toegang'
import { VESTIGING_LABEL, type Vestiging } from '@/lib/personeel/vestigingen'
import { LaagKeuze } from './LaagKeuze'

// De schil van elke pagina: de club (alleen voor wie er meer dan een ziet) en
// de onderdelen van deze laag. Voor Kane daarboven "Bekijk als".

interface Props {
  toegang: Toegang
  actief: Onderdeel | null
  /** De club uit het adres; null = alle clubs. */
  club: Plek | null
  /** Ander adres per club, bijvoorbeeld om de gekozen week te houden. */
  clubHref?: (v: Vestiging | null) => string
  /** De clubkeuze weglaten als de pagina zelf al een clubkeuze heeft. */
  zonderClubs?: boolean
  children: ReactNode
}

export function Schil({ toegang, actief, club, clubHref, zonderClubs = false, children }: Props) {
  const { sessie, kane } = toegang
  const hier = menuClub(sessie, club)
  const clubs = zonderClubs || !isPerClub(actief) ? [] : zichtbareVestigingen(sessie)
  const naarClub = clubHref ?? ((v: Vestiging | null) => appPad(actief, v))
  return (
    <>
      {kane ? <LaagKeuze laag={sessie.laag} /> : null}

      {clubs.length > 1 ? (
        <nav className="pa-lagen" aria-label="Club">
          <span className="ptd-label">Club</span>
          <div className="pa-rij">
            {sessie.laag === 'regio' ? <Link href={naarClub(null)} className="ptd-chip" aria-current={club === null ? 'true' : undefined}>Alle clubs</Link> : null}
            {clubs.map((v) => (
              <Link key={v} href={naarClub(v)} className="ptd-chip" aria-current={v === club ? 'true' : undefined}>{VESTIGING_LABEL[v]}</Link>
            ))}
          </div>
        </nav>
      ) : null}

      <nav className="pa-nav" aria-label="Personeelsapp">
        <Link href={appPad(null, hier)} className="ptd-chip" aria-current={actief === null ? 'true' : undefined}>Vandaag</Link>
        {onderdelenVan(sessie.laag).map((o) => (
          <Link key={o} href={appPad(o, hier)} className="ptd-chip" aria-current={o === actief ? 'true' : undefined}>
            {ONDERDEEL[o].titel}
          </Link>
        ))}
      </nav>

      {children}
    </>
  )
}
