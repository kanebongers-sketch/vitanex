import Link from 'next/link'
import { BookOpen, CircleAlert } from 'lucide-react'
import type { Protocol } from '@/lib/personeel/smartcom-opslag'

/** Protocollen onder elkaar; `metHoofdstuk` bij zoeken en belangrijk, waar ze door elkaar staan. */
export function ProtocolLijst({ items, href, metHoofdstuk = false }: { items: readonly Protocol[]; href: (id: string) => string; metHoofdstuk?: boolean }) {
  return (
    <ul className="pa-protocollen">
      {items.map((p) => (
        <li key={p.id}>
          <Link href={href(p.id)} className="pa-protocol-rij">
            {p.belangrijk ? <CircleAlert aria-label="Belangrijk" size={18} className="pa-status-open" /> : <BookOpen aria-hidden size={18} />}
            <span><strong>{p.titel}</strong><small>{metHoofdstuk ? `${p.hoofdstuk} · ` : ''}{p.gepubliceerd ? `Versie ${p.versie}` : 'Concept'}</small></span>
          </Link>
        </li>
      ))}
    </ul>
  )
}
