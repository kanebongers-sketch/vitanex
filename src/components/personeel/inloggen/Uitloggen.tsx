'use client'

import { useState } from 'react'
import { INLOG_PAD } from '@/lib/personeel/paden'
import { toegangPost } from './post'

/** Dit toestel uitloggen. */
export function Uitloggen() {
  const [stand, setStand] = useState<'klaar' | 'bezig' | 'fout'>('klaar')
  return (
    <button type="button" className="ff-lifeos" disabled={stand === 'bezig'} onClick={async () => {
      setStand('bezig')
      const r = await toegangPost('uitloggen')
      if (r.ok) window.location.assign(INLOG_PAD)
      else setStand('fout')
    }}>{stand === 'bezig' ? 'Bezig…' : stand === 'fout' ? 'Lukte niet, opnieuw' : 'Uitloggen'}</button>
  )
}
