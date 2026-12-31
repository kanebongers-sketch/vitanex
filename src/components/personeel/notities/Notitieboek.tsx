'use client'

import { useRef, useState } from 'react'
import { useSearchParams } from 'next/navigation'
import { Pin, SquarePen } from 'lucide-react'
import { PLEK_LABEL, sorteer, voorbeeld, zoek, type Notitie, type Plek } from '@/lib/personeel/notities'
import { appPad } from '@/lib/personeel/paden'
import { opMoment } from '@/lib/personeel/taken-weergave'
import { Vel } from './Vel'

// Het notitieboek van een club (opdracht Kane 31-12-2026, "zoals notes op
// apple"): links de lijst, rechts het open vel. Op de telefoon een van de twee.
// Welke notitie open is staat in het adres, dus vorige en vernieuwen werken.

interface Props {
  notities: readonly Notitie[]
  plek: Plek
  magWeg: boolean
}

export function Notitieboek({ notities, plek, magWeg }: Props) {
  const adres = useSearchParams()
  const [vraag, setVraag] = useState('')
  // Een nieuw vel krijgt tijdens het typen een id, maar blijft hetzelfde vel.
  const [vers, setVers] = useState<{ nr: number; id: string | null }>({ nr: 0, id: null })
  const bewaarRef = useRef<(() => Promise<boolean>) | null>(null)

  const lijst = sorteer(notities)
  const gevonden = zoek(lijst, vraag)
  const gevraagd = adres?.get('notitie') ?? null
  const nieuw = adres?.get('nieuw') === '1'
  const gekozen = lijst.find((n) => n.id === gevraagd) ?? null
  const isVers = nieuw || (gevraagd !== null && gevraagd === vers.id)
  // Op de pc staat er altijd een vel open: het bovenste, of een leeg vel.
  const open = isVers ? gekozen : gekozen ?? lijst[0] ?? null
  const inBeeld = isVers || gekozen !== null

  const naar = (zoekdeel: Record<string, string>, vervang = false) => {
    const pad = appPad('notities', plek, zoekdeel)
    if (vervang) window.history.replaceState(null, '', pad)
    else window.history.pushState(null, '', pad)
  }
  /** Eerst het open vel bewaren; lukt dat niet, dan blijft het open staan. */
  const na = async (doe: () => void) => { if ((await bewaarRef.current?.()) !== false) doe() }

  return (
    <div className="pa-notes" data-vel={inBeeld || undefined}>
      <section className="pa-notes-lijst" aria-label={`Notities ${PLEK_LABEL[plek]}`}>
        <div className="pa-notes-balk">
          <input className="ptd-invoer" type="search" value={vraag} onChange={(e) => setVraag(e.target.value)} placeholder="Zoeken" aria-label="Zoeken in notities" />
          <button type="button" className="ptd-knop ptd-knop--primair" onClick={() => void na(() => { setVers((v) => ({ nr: v.nr + 1, id: null })); naar({ nieuw: '1' }) })}>
            <SquarePen size={18} aria-hidden /> Nieuw
          </button>
        </div>
        {gevonden.length === 0 ? (
          <p className="ptd-hint">{vraag ? `Niets gevonden met "${vraag}".` : 'Nog geen notities. Tik op Nieuw en begin met typen.'}</p>
        ) : (
          <ul>
            {gevonden.map((n) => (
              <li key={n.id}>
                <button type="button" className="pa-notes-rij" aria-current={n.id === open?.id ? 'true' : undefined} onClick={() => void na(() => naar({ notitie: n.id }))}>
                  <strong>{n.vastgezet ? <Pin aria-label="Vastgezet" size={13} /> : null}{n.titel}</strong>
                  <span>{opMoment(n.bijgewerktOp)}{n.inhoud ? ` · ${voorbeeld(n.inhoud, 70)}` : ''}</span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>
      <Vel
        key={isVers || !open ? `vers-${vers.nr}` : open.id}
        notitie={open}
        plek={plek}
        magWeg={magWeg}
        focus={nieuw}
        bewaarRef={bewaarRef}
        opTypen={() => { if (open && !inBeeld) naar({ notitie: open.id }, true) }}
        opGemaakt={(id) => { setVers((v) => ({ ...v, id })); naar({ notitie: id }, true) }}
        opTerug={() => void na(() => naar({}))}
        opWeg={() => naar({}, true)}
      />
    </div>
  )
}
