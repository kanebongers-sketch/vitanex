import Link from 'next/link'
import { OPEN, wisselFilter, type RoosterFilter } from '@/lib/personeel/rooster-filter'
import type { Medewerker } from '@/lib/personeel/rooster-opslag'

// Filteren op persoon (opdracht Kane 31-12-2026): een of meer namen aantikken.
// De keuze staat in het adres en blijft staan als je naar een andere week gaat.

interface Props {
  mensen: readonly Medewerker[]
  filter: RoosterFilter
  open: number
  href: (filter: RoosterFilter) => string
}

export function PersoonFilter({ mensen, filter, open, href }: Props) {
  const chip = (id: string) => ({ className: 'ptd-chip', href: href(wisselFilter(filter, id)), scroll: false, 'aria-current': filter.includes(id) || undefined })
  return (
    <nav className="pa-rij pa-persoonfilter" aria-label="Filteren op persoon">
      <Link className="ptd-chip" href={href([])} scroll={false} aria-current={filter.length === 0 || undefined}>Iedereen</Link>
      {mensen.map((m) => <Link key={m.id} {...chip(m.id)}><span className={`pa-mens-stip pa-kleur-${m.kleur}`} aria-hidden />{m.naam}</Link>)}
      {open > 0 || filter.includes(OPEN) ? <Link {...chip(OPEN)}>Open diensten <small>{open}</small></Link> : null}
    </nav>
  )
}
