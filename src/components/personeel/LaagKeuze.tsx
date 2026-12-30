'use client'

import { useRouter } from 'next/navigation'
import { ALS_COOKIE } from '@/lib/personeel/cookies'
import { LAGEN, LAAG_LABEL, LAAG_UITLEG, type Laag } from '@/lib/personeel/lagen'
import { appPad } from '@/lib/personeel/paden'

// "Bekijk als" (alleen Kane): de app zien en gebruiken met de rechten van een
// andere laag. De keuze staat in een cookie; die geeft nooit extra rechten.

function bewaarLaag(l: Laag): void {
  document.cookie = `${ALS_COOKIE}=${l}; path=/; samesite=lax`
}

export function LaagKeuze({ laag }: { laag: Laag }) {
  const router = useRouter()
  function kies(l: Laag) {
    bewaarLaag(l)
    router.push(appPad(null, null))
    router.refresh()
  }
  return (
    <div className="pa-lagen" role="group" aria-label="Bekijk als">
      <span className="ptd-label">Bekijk als</span>
      <div className="pa-rij">
        {LAGEN.map((l) => (
          <button key={l} type="button" className="ptd-chip" aria-pressed={l === laag} title={LAAG_UITLEG[l]} onClick={() => kies(l)}>{LAAG_LABEL[l]}</button>
        ))}
      </div>
    </div>
  )
}
