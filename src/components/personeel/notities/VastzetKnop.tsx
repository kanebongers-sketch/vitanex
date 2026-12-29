'use client'

import { Pin, PinOff } from 'lucide-react'
import { useActie } from '../useActie'

export function VastzetKnop({ id, vastgezet }: { id: string; vastgezet: boolean }) {
  const { doe, bezig, fout } = useActie('notities')
  return (
    <span>
      <button type="button" className="ptd-knop ptd-knop--klein" disabled={bezig} onClick={() => void doe('vastzetten', { id, vastgezet: !vastgezet })}>
        {vastgezet ? <PinOff aria-hidden size={16} /> : <Pin aria-hidden size={16} />} {vastgezet ? 'Losmaken' : 'Vastzetten'}
      </button>
      {fout ? <span className="ptd-fout" role="alert"> {fout}</span> : null}
    </span>
  )
}
