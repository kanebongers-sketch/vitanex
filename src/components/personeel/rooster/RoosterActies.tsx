'use client'

import { useState } from 'react'
import { BevestigKnop } from '../BevestigKnop'
import { useActie, type ActieAntwoord } from '../useActie'

// Week kopiëren naar de volgende week, een mededeling weghalen (planner) en
// een open dienst oppakken (trainer).

const getal = (v: unknown): number => (typeof v === 'number' ? v : 0)
const diensten = (n: number) => `${n} ${n === 1 ? 'dienst' : 'diensten'}`

function kopieTekst(a: ActieAntwoord): string {
  const [afwezig, bezet, over] = [getal(a.afwezig), getal(a.bezet), getal(a.overgeslagen)]
  return [
    `${diensten(getal(a.aantal))} gekopieerd naar volgende week.`,
    afwezig > 0 ? `${diensten(afwezig)} open gezet door ziekte of verlof.` : '',
    bezet > 0 ? `${diensten(bezet)} open gezet omdat iemand dan niet kan.` : '',
    over > 0 ? `${over} ${over === 1 ? 'dag' : 'dagen'} overgeslagen: daar stonden al diensten.` : '',
  ].filter(Boolean).join(' ')
}

export function KopieerWeekKnop({ maandag, vestiging }: { maandag: string; vestiging: string }) {
  const { doe, bezig, fout } = useActie('rooster')
  const [klaar, setKlaar] = useState<string | null>(null)
  async function kopieer() {
    setKlaar(null)
    const a = await doe('kopieerWeek', { maandag, vestiging })
    if (a) setKlaar(kopieTekst(a))
  }
  return (
    <span className="pa-mens-acties pa-links">
      <BevestigKnop label="Week kopiëren naar volgende week" className="ptd-knop ptd-knop--klein" bevestig="Kopiëren" bezig={bezig} onBevestig={kopieer}
        vraag="Alle diensten van deze week naar volgende week kopiëren?" />
      {klaar ? <span className="ptd-hint" role="status">{klaar}</span> : null}
      {fout ? <span className="ptd-fout" role="alert">{fout}</span> : null}
    </span>
  )
}

export function NeemKnop({ id, medewerkerId }: { id: string; medewerkerId: string }) {
  const { doe, bezig, fout } = useActie('rooster')
  return (
    <span className="pa-mens-acties pa-links">
      <button type="button" className="ptd-knop ptd-knop--klein ptd-knop--primair" disabled={bezig} onClick={() => void doe('neem', { id, medewerkerId })}>Oppakken</button>
      {fout ? <span className="ptd-fout" role="alert">{fout}</span> : null}
    </span>
  )
}

export function MededelingWegKnop({ id }: { id: string }) {
  const { doe, bezig, fout } = useActie('rooster')
  return (
    <span className="pa-mens-acties">
      <BevestigKnop label="Verwijderen" className="ptd-tekstknop pa-gevaar" vraag="Uit het rooster halen?" bevestig="Verwijderen" bezig={bezig} onBevestig={() => doe('notitieWeg', { id })} />
      {fout ? <span className="ptd-fout" role="alert">{fout}</span> : null}
    </span>
  )
}
