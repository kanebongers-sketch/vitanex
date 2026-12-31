import type { ReactNode } from 'react'
import { zichtbarePlekken, zichtbareVestigingen } from '@/lib/personeel/afscherming'
import { menuBoek, menuClub } from '@/lib/personeel/club-keuze'
import type { Onderdeel } from '@/lib/personeel/lagen'
import type { Plek } from '@/lib/personeel/notities'
import { appPad, isPerClub } from '@/lib/personeel/paden'
import type { Toegang } from '@/lib/personeel/toegang'
import { VESTIGING_LABEL, type Vestiging } from '@/lib/personeel/vestigingen'
import { ClubKeuze, type ClubOptie } from './ClubKeuze'
import { LaagKeuze } from './LaagKeuze'
import { PaNav } from './PaNav'

// De schil van elke pagina: de navigatie van deze laag en de club (alleen voor
// wie er meer dan een ziet). Voor Kane daarnaast "Bekijk als".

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
  const boeken = zichtbarePlekken(sessie)
  const clubs = zonderClubs || !isPerClub(actief) ? [] : zichtbareVestigingen(sessie).filter((v) => actief !== 'notities' || boeken.includes(v))
  const naarClub = clubHref ?? ((v: Vestiging | null) => appPad(actief, v))
  const opties: ClubOptie[] = clubs.length < 2 ? [] : [
    ...(sessie.laag === 'regio' ? [{ sleutel: 'alle', label: 'Alle clubs', href: naarClub(null), gekozen: club === null }] : []),
    ...clubs.map((v) => ({ sleutel: v, label: VESTIGING_LABEL[v], href: naarClub(v), gekozen: v === club })),
  ]
  return (
    <>
      <PaNav laag={sessie.laag} pt={sessie.pt} actief={actief} club={menuClub(sessie, club)} boek={menuBoek(sessie, club)} account={!kane} uit={toegang.uit} />
      {opties.length > 0 || kane ? (
        <div className="pa-kiesbalk">
          {opties.length > 0 ? <ClubKeuze opties={opties} /> : null}
          {kane ? <LaagKeuze als={sessie.laag === 'trainer' && sessie.pt ? 'pt' : sessie.laag} /> : null}
        </div>
      ) : null}
      {children}
    </>
  )
}
