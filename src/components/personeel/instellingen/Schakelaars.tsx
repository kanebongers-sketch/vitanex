'use client'

import { useState } from 'react'
import { ONDERDEEL } from '@/lib/personeel/lagen'
import { SCHAKELBAAR, type Schakelbaar } from '@/lib/personeel/instellingen'
import type { Vestiging } from '@/lib/personeel/vestigingen'
import { useActie } from '../useActie'

// De onderdelen van een club met een vinkje. Elk vinkje slaat meteen op.

/** Wat er verder verandert als dit uit gaat; alleen waar dat niet vanzelf spreekt. */
const LET_OP: Partial<Record<Schakelbaar, string>> = {
  rooster: 'Zonder rooster komen er geen nieuwe diensten bij, en dus ook geen uren om door te geven.',
  afwezig: 'De knop om de clubmanager te bellen blijft op Vandaag staan.',
}

export function Schakelaars({ vestiging, uit }: { vestiging: Vestiging; uit: readonly Schakelbaar[] }) {
  const { doe, bezig, fout } = useActie('instellingen')
  const [net, setNet] = useState<{ onderdeel: Schakelbaar; aan: boolean } | null>(null)

  async function zet(onderdeel: Schakelbaar, aan: boolean) {
    setNet({ onderdeel, aan })
    if (!(await doe('onderdeel', { vestiging, onderdeel, aan }))) setNet(null)
  }

  return (
    <>
      <ul className="pa-schakelaars">
        {SCHAKELBAAR.map((o) => {
          const aan = bezig && net?.onderdeel === o ? net.aan : !uit.includes(o)
          return (
            <li key={o}>
              <label>
                <input type="checkbox" checked={aan} disabled={bezig} onChange={(e) => void zet(o, e.target.checked)} />
                <span><strong>{ONDERDEEL[o].titel}</strong><small>{ONDERDEEL[o].kort}{!aan && LET_OP[o] ? ` ${LET_OP[o]}` : ''}</small></span>
              </label>
            </li>
          )
        })}
        <li>
          <label>
            <input type="checkbox" checked disabled readOnly />
            <span><strong>{ONDERDEEL.uren.titel}</strong><small>Staat altijd aan: nodig om de uren op tijd door te geven.</small></span>
          </label>
        </li>
      </ul>
      <p className="ptd-hint" role="status">{bezig ? 'Opslaan…' : net ? `${ONDERDEEL[net.onderdeel].titel} staat ${net.aan ? 'aan' : 'uit'}.` : ''}</p>
      {fout ? <p className="ptd-fout" role="alert">{fout}</p> : null}
    </>
  )
}
