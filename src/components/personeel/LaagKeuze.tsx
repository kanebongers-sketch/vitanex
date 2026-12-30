'use client'

import { useRouter } from 'next/navigation'
import { ALS_COOKIE } from '@/lib/personeel/cookies'
import { LAGEN, LAAG_LABEL, isLaag, type Laag } from '@/lib/personeel/lagen'
import { appPad } from '@/lib/personeel/paden'

// "Bekijk als" (alleen Kane): de app zien en gebruiken met de rechten van een
// andere laag. De keuze staat in een cookie; die geeft nooit extra rechten.

function bewaarLaag(l: Laag): void {
  document.cookie = `${ALS_COOKIE}=${l}; path=/; samesite=lax`
}

export function LaagKeuze({ laag }: { laag: Laag }) {
  const router = useRouter()
  function kies(l: string) {
    if (!isLaag(l)) return
    bewaarLaag(l)
    router.push(appPad(null, null))
    router.refresh()
  }
  return (
    <label className="pa-kies pa-kies--test">
      <span>Bekijk als</span>
      <select className="ptd-invoer" value={laag} onChange={(e) => kies(e.target.value)}>
        {LAGEN.map((l) => <option key={l} value={l}>{LAAG_LABEL[l]}</option>)}
      </select>
    </label>
  )
}
