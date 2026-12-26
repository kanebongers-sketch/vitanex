'use client'

import { useState, type ReactNode } from 'react'
import { useRouter } from 'next/navigation'
import { leesLeeg, ptApi } from './api'

/** Dit toestel uitloggen (bv. een gedeelde telefoon). Staat in Meer/Account van de navigatie. */
export function UitlogKnop({ code, icoon }: { code: string; icoon?: ReactNode }) {
  const router = useRouter()
  const [bezig, setBezig] = useState(false)
  return (
    <button
      type="button"
      className="ff-meer-knop"
      disabled={bezig}
      onClick={async () => {
        setBezig(true)
        await ptApi(code, 'uitloggen', 'POST', undefined, leesLeeg)
        router.refresh()
      }}
    >
      {icoon}
      <span>{bezig ? 'Bezig…' : 'Uitloggen'}</span>
    </button>
  )
}
