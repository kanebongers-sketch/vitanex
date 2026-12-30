'use client'

import { moetVandaag, takenVanVandaag, type Taak } from '@/lib/personeel/taken'
import { useAfvinken } from './AfvinkContext'

/** Hoeveel er vandaag nog moet; telt mee met elk vinkje. */
export function NogTeDoen({ taken, week }: { taken: Taak[]; week: string[] }) {
  const { afvinkingen, vandaag } = useAfvinken()
  const nog = moetVandaag(takenVanVandaag(taken, afvinkingen, week, vandaag))
  return (
    <p className="ptd-hint" aria-live="polite">
      {nog === 0 ? 'Alles wat vandaag moet is gedaan.' : <>Vandaag nog te doen: <strong>{nog}</strong> {nog === 1 ? 'taak' : 'taken'}.</>}
    </p>
  )
}
