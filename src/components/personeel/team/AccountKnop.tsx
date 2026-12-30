'use client'

import { useState } from 'react'
import { useActie } from '../useActie'

// Iemand (of een clubcomputer) laten inloggen: een link per mail, of als mailen
// niet kan een link om zelf door te sturen.

interface Props {
  wie: { id: string } | { vestiging: string }
  naam: string
  heeftWachtwoord: boolean
}

export function AccountKnop({ wie, naam, heeftWachtwoord }: Props) {
  const { doe, bezig, fout } = useActie('beheer')
  const [uit, setUit] = useState<{ gemaild?: string; link?: string } | null>(null)
  const [gekopieerd, setGekopieerd] = useState(false)
  const [uitgelogd, setUitgelogd] = useState(false)

  async function nodigUit() {
    setGekopieerd(false)
    const r = await doe('id' in wie ? 'uitnodigen' : 'clubcomputer', wie)
    if (r) setUit({ gemaild: typeof r.gemaild === 'string' ? r.gemaild : undefined, link: typeof r.link === 'string' ? r.link : undefined })
  }

  return (
    <div className="pa-account">
      <button type="button" className="ptd-knop ptd-knop--klein" disabled={bezig} onClick={() => void nodigUit()} aria-label={`${heeftWachtwoord ? 'Nieuwe link' : 'Uitnodigen'}: ${naam}`}>
        {bezig ? 'Bezig…' : heeftWachtwoord ? 'Nieuwe link' : 'Uitnodigen'}
      </button>
      {heeftWachtwoord ? (
        <button type="button" className="ptd-tekstknop" disabled={bezig} aria-label={`Overal uitloggen: ${naam}`} onClick={async () => setUitgelogd((await doe('uitloggen', wie)) !== null)}>
          Overal uitloggen
        </button>
      ) : null}
      {uitgelogd ? <p className="ptd-hint pa-status-af" role="status">Op alle toestellen uitgelogd.</p> : null}
      {uit?.gemaild ? <p className="ptd-hint pa-status-af" role="status">Link gestuurd naar {uit.gemaild}.</p> : null}
      {uit?.link ? (
        <div role="status">
          <p className="ptd-hint">Stuur deze link zelf door aan {naam}. Hij werkt een week en een keer.</p>
          <input className="ptd-invoer" readOnly value={uit.link} aria-label={`Link voor ${naam}`} onFocus={(e) => e.currentTarget.select()} />
          <button type="button" className="ptd-tekstknop" onClick={() => void navigator.clipboard.writeText(uit.link ?? '').then(() => setGekopieerd(true), () => setGekopieerd(false))}>{gekopieerd ? 'Gekopieerd' : 'Kopieer de link'}</button>
        </div>
      ) : null}
      {fout ? <p className="ptd-fout" role="alert">{fout}</p> : null}
    </div>
  )
}
