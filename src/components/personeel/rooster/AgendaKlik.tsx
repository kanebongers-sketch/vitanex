'use client'

import { useState, type MouseEvent } from 'react'
import { useRouter } from 'next/navigation'
import { minutenNaarTijd } from '@/lib/personeel/tijd'

// Klikken in een lege plek van de agenda, zoals in Google Agenda: het
// tijdstip onder de muis (per half uur) opent een nieuwe dienst op die dag
// en tijd. Bij bewegen een spookblok met de tijd. Toetsenbordgebruikers
// hebben de "+ Dienst"-links onder de agenda.

interface Props {
  /** URL van het formulier voor deze dag, zonder begintijd. */
  href: string
  van: number
  tot: number
}

const STAP = 30

export function AgendaKlik({ href, van, tot }: Props) {
  const router = useRouter()
  const [spook, setSpook] = useState<{ top: number; tijd: string } | null>(null)

  function tijdOp(e: MouseEvent<HTMLDivElement>): { top: number; tijd: string } {
    const r = e.currentTarget.getBoundingClientRect()
    const totaal = (tot - van) * 60
    const ruw = ((e.clientY - r.top) / r.height) * totaal
    const min = Math.max(0, Math.min(totaal - STAP, Math.floor(ruw / STAP) * STAP))
    return { top: (min / totaal) * 100, tijd: minutenNaarTijd(van * 60 + min) }
  }

  return (
    <div
      className="pa-agenda-klik"
      onMouseMove={(e) => setSpook(tijdOp(e))}
      onMouseLeave={() => setSpook(null)}
      onClick={(e) => router.push(`${href}&begin=${tijdOp(e).tijd}`)}
    >
      {spook ? (
        <span className="pa-agenda-spook" style={{ top: `${spook.top}%`, height: `${(STAP / ((tot - van) * 60)) * 100}%` }}>
          + {spook.tijd}
        </span>
      ) : null}
    </div>
  )
}
