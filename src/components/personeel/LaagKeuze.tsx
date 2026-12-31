'use client'

import { useRouter } from 'next/navigation'
import { ALS_COOKIE } from '@/lib/personeel/cookies'
import { ALS_KEUZES, alsLabel, isAls, type Als } from '@/lib/personeel/lagen'
import { appPad } from '@/lib/personeel/paden'

// "Bekijk als" (alleen Kane): de app zien en gebruiken met de rechten van een
// andere laag. De keuze staat in een cookie; die geeft nooit extra rechten.

function bewaar(l: Als): void {
  document.cookie = `${ALS_COOKIE}=${l}; path=/; samesite=lax`
}

export function LaagKeuze({ als }: { als: Als }) {
  const router = useRouter()
  function kies(l: string) {
    if (!isAls(l)) return
    bewaar(l)
    router.push(appPad(null, null))
    router.refresh()
  }
  return (
    <label className="pa-kies pa-kies--test">
      <span>Bekijk als</span>
      <select className="ptd-invoer" value={als} onChange={(e) => kies(e.target.value)}>
        {ALS_KEUZES.map((l) => <option key={l} value={l}>{alsLabel(l)}</option>)}
      </select>
    </label>
  )
}
