import Link from 'next/link'
import type { ReactNode } from 'react'
import { zichtbareVestigingen } from '@/lib/personeel/afscherming'
import { menuClub, testSessie } from '@/lib/personeel/club-keuze'
import { LAGEN, LAAG_LABEL, LAAG_UITLEG, ONDERDEEL, onderdelenVan, type Laag, type Onderdeel } from '@/lib/personeel/lagen'
import type { Plek } from '@/lib/personeel/notities'
import { appPad, isPerClub } from '@/lib/personeel/paden'
import { VESTIGING_LABEL, type Vestiging } from '@/lib/personeel/vestigingen'

// De schil van elke pagina in de testomgeving: bovenaan "Bekijk als" (de vier
// lagen, zodat Kane elke laag kan proberen zonder extra accounts), daaronder de
// club (alleen voor wie er meer dan een ziet) en de onderdelen van die laag.

interface Props {
  laag: Laag
  actief: Onderdeel | null
  /** De club uit het adres; null = alle clubs. */
  club: Plek | null
  /** Ander adres per club, bijvoorbeeld om de gekozen week te houden. */
  clubHref?: (v: Vestiging | null) => string
  /** De clubkeuze weglaten als de pagina zelf al een clubkeuze heeft. */
  zonderClubs?: boolean
  children: ReactNode
}

export function TestSchil({ laag, actief, club, clubHref, zonderClubs = false, children }: Props) {
  const sessie = testSessie(laag)
  const hier = menuClub(sessie, club)
  const clubs = zonderClubs || !isPerClub(actief) ? [] : zichtbareVestigingen(sessie)
  const naarClub = clubHref ?? ((v: Vestiging | null) => appPad(actief, laag, v))
  return (
    <>
      <div className="pa-band" role="note">
        <strong>Testomgeving</strong>
        <span>Alleen jij ziet dit. Niets hier is al live voor het team.</span>
      </div>

      <nav className="pa-lagen" aria-label="Bekijk als">
        <span className="ptd-label">Bekijk als</span>
        <div className="pa-rij">
          {LAGEN.map((l) => (
            <Link key={l} href={appPad(actief, l, menuClub(testSessie(l), club))} className="ptd-chip" aria-current={l === laag ? 'true' : undefined} title={LAAG_UITLEG[l]}>
              {LAAG_LABEL[l]}
            </Link>
          ))}
        </div>
      </nav>

      {clubs.length > 1 ? (
        <nav className="pa-lagen" aria-label="Club">
          <span className="ptd-label">Club</span>
          <div className="pa-rij">
            {laag === 'regio' ? <Link href={naarClub(null)} className="ptd-chip" aria-current={club === null ? 'true' : undefined}>Alle clubs</Link> : null}
            {clubs.map((v) => (
              <Link key={v} href={naarClub(v)} className="ptd-chip" aria-current={v === club ? 'true' : undefined}>{VESTIGING_LABEL[v]}</Link>
            ))}
          </div>
        </nav>
      ) : null}

      <nav className="pa-nav" aria-label="Personeelsapp">
        <Link href={appPad(null, laag, hier)} className="ptd-chip" aria-current={actief === null ? 'true' : undefined}>Vandaag</Link>
        {onderdelenVan(laag).map((o) => (
          <Link key={o} href={appPad(o, laag, hier)} className="ptd-chip" aria-current={o === actief ? 'true' : undefined}>
            {ONDERDEEL[o].titel}
          </Link>
        ))}
      </nav>

      {children}
    </>
  )
}
