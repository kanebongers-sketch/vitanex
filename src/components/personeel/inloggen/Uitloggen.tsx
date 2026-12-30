'use client'

import { useState } from 'react'
import { LogOut } from 'lucide-react'
import { INLOG_PAD } from '@/lib/personeel/paden'
import { toegangPost } from './post'

/** Dit toestel uitloggen; staat in het menu onder Meer of Account. */
export function Uitloggen() {
  const [stand, setStand] = useState<'klaar' | 'bezig' | 'fout'>('klaar')
  return (
    <button type="button" className="pa-meer-knop" disabled={stand === 'bezig'} onClick={async () => {
      setStand('bezig')
      const r = await toegangPost('uitloggen')
      if (r.ok) window.location.assign(INLOG_PAD)
      else setStand('fout')
    }}>
      <LogOut aria-hidden strokeWidth={2} />
      <span role="status">{stand === 'bezig' ? 'Bezig met uitloggen' : stand === 'fout' ? 'Uitloggen lukte niet, probeer opnieuw' : 'Uitloggen'}</span>
    </button>
  )
}
