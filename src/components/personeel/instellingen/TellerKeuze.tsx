'use client'

import { useState } from 'react'
import { TAAK_SOORTEN, TAAK_SOORT_LABEL } from '@/lib/personeel/invoer'
import { TELLERS, TELLER_LABEL, opMoment, tellerVan, type Taak, type Teller } from '@/lib/personeel/taken'
import type { Vestiging } from '@/lib/personeel/vestigingen'
import { useActie } from '../useActie'

// Per taak kiezen bij welke teller hij hoort, of een hele lijst in een keer
// (opdracht Kane 31-12-2026). Elke keuze slaat meteen op. De taak blijft in zijn
// eigen lijst staan; alleen het tellen verandert.

function Knoppen({ wat, nu, bezig, kies }: { wat: string; nu: Teller | null; bezig: boolean; kies: (t: Teller) => void }) {
  return (
    <div className="pa-tellerkeuze" role="group" aria-label={`${wat} telt mee bij`}>
      {TELLERS.map((t) => (
        <button key={t} type="button" className="ptd-chip" aria-pressed={nu === t} disabled={bezig} onClick={() => { if (nu !== t) kies(t) }}>
          {t === 'poets' ? 'Poets' : 'Dagelijks'}
        </button>
      ))}
    </div>
  )
}

export function TellerKeuze({ vestiging, taken }: { vestiging: Vestiging; taken: readonly Taak[] }) {
  const { doe, bezig, fout } = useActie('instellingen')
  const [net, setNet] = useState<{ ids: readonly string[]; teller: Teller } | null>(null)
  const van = (t: Taak): Teller => (bezig && net?.ids.includes(t.id) ? net.teller : tellerVan(t))

  async function zet(ids: readonly string[], teller: Teller) {
    setNet({ ids, teller })
    if (!(await doe('teller', { vestiging, ids, teller }))) setNet(null)
  }

  return (
    <>
      <p className="pa-telleroverzicht">
        {TELLERS.map((t) => <span key={t}>{TELLER_LABEL[t]}: <strong>{taken.filter((x) => van(x) === t).length}</strong></span>)}
      </p>
      {TAAK_SOORTEN.map((s) => {
        const lijst = opMoment(taken.filter((t) => t.soort === s))
        if (lijst.length === 0) return null
        const keuzes = new Set(lijst.map(van))
        return (
          <section key={s} className="pa-tellerlijst" aria-label={TAAK_SOORT_LABEL[s]}>
            <div className="pa-tellerrij pa-tellerrij--kop">
              <h3>{TAAK_SOORT_LABEL[s]} <small>hele lijst</small></h3>
              <Knoppen wat={`Hele lijst ${TAAK_SOORT_LABEL[s]}`} nu={keuzes.size === 1 ? [...keuzes][0] : null} bezig={bezig} kies={(t) => void zet(lijst.map((x) => x.id), t)} />
            </div>
            <ul>
              {lijst.map((t) => (
                <li key={t.id} className="pa-tellerrij">
                  <span>{t.titel}</span>
                  <Knoppen wat={t.titel} nu={van(t)} bezig={bezig} kies={(x) => void zet([t.id], x)} />
                </li>
              ))}
            </ul>
          </section>
        )
      })}
      <p className="ptd-hint" role="status">{bezig ? 'Opslaan…' : net ? 'Opgeslagen.' : ''}</p>
      {fout ? <p className="ptd-fout" role="alert">{fout}</p> : null}
    </>
  )
}
