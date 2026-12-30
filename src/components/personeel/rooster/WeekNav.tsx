import Link from 'next/link'

// Vorige en volgende week, met een snelle weg terug naar deze week.

interface Props {
  week: number
  vorige: string
  volgende: string
  /** Null = dit is deze week al. */
  nu: string | null
}

export function WeekNav({ week, vorige, volgende, nu }: Props) {
  return (
    <nav className="pa-weeknav" aria-label="Week kiezen">
      <Link className="ptd-knop ptd-knop--klein" href={vorige}>Vorige</Link>
      <strong>Week {week}</strong>
      <Link className="ptd-knop ptd-knop--klein" href={volgende}>Volgende</Link>
      {nu ? <Link className="ptd-tekstknop" href={nu}>Deze week</Link> : null}
    </nav>
  )
}
