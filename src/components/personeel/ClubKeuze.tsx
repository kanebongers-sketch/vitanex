'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'

// Van club wisselen: op de telefoon een keuzelijst (een regel hoog), op een
// breed scherm alle clubs naast elkaar. De andere vorm staat op display: none,
// dus een schermlezer leest er altijd maar een voor.

export interface ClubOptie {
  sleutel: string
  label: string
  href: string
  gekozen: boolean
}

export function ClubKeuze({ opties }: { opties: readonly ClubOptie[] }) {
  const router = useRouter()
  const nu = opties.find((o) => o.gekozen)
  return (
    <>
      <label className="pa-kies pa-club-smal">
        <span>Club</span>
        <select className="ptd-invoer" value={nu?.sleutel ?? ''} onChange={(e) => {
          const naar = opties.find((o) => o.sleutel === e.target.value)
          if (naar) router.push(naar.href)
        }}>
          {nu ? null : <option value="" disabled>Kies een club</option>}
          {opties.map((o) => <option key={o.sleutel} value={o.sleutel}>{o.label}</option>)}
        </select>
      </label>
      <nav className="pa-club-breed" aria-label="Club">
        {opties.map((o) => <Link key={o.sleutel} href={o.href} className="ptd-chip" aria-current={o.gekozen ? 'true' : undefined}>{o.label}</Link>)}
      </nav>
    </>
  )
}
