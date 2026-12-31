'use client'

import { useEffect, useRef, type RefObject } from 'react'
import { ChevronLeft, Pin, PinOff } from 'lucide-react'
import { MAX_VEL, type Notitie, type Plek } from '@/lib/personeel/notities'
import { opMoment } from '@/lib/personeel/taken-weergave'
import { BevestigKnop } from '../BevestigKnop'
import { useActie } from '../useActie'
import { useVel, type VelStatus } from './useVel'

// Het open vel, zoals Notities op de iPhone: typen en klaar. De eerste regel is
// de titel in de lijst. Geen knop Opslaan; bovenin staat of het bewaard is.

const STATUS: Record<VelStatus, string> = {
  rust: '', typt: '', bezig: 'Opslaan…', bewaard: 'Opgeslagen', leeg: 'Een leeg vel wordt niet opgeslagen', fout: 'Niet opgeslagen',
}

interface Props {
  notitie: Notitie | null
  plek: Plek
  magWeg: boolean
  /** Meteen kunnen typen (Nieuwe notitie). */
  focus: boolean
  /** Hiermee laat het boek dit vel bewaren voor het een ander opent. */
  bewaarRef: RefObject<(() => Promise<boolean>) | null>
  opGemaakt: (id: string) => void
  /** Er wordt getypt: het boek houdt dit vel vast, ook als de lijst verandert. */
  opTypen: () => void
  opTerug: () => void
  opWeg: () => void
}

export function Vel({ notitie, plek, magWeg, focus, bewaarRef, opGemaakt, opTypen, opTerug, opWeg }: Props) {
  const { tekst, status, fout, typ, bewaar, alsNieuw, vergeet } = useVel({ notitie, plek, opGemaakt })
  const actie = useActie('notities')
  const veld = useRef<HTMLTextAreaElement>(null)

  useEffect(() => {
    bewaarRef.current = bewaar
    return () => { bewaarRef.current = null }
  }, [bewaarRef, bewaar])
  useEffect(() => { if (focus) veld.current?.focus() }, [focus])

  async function verwijder(id: string) {
    if (!(await actie.doe('weg', { id }))) return
    vergeet()
    opWeg()
  }

  return (
    <section className="pa-vel" aria-label={notitie ? `Notitie ${notitie.titel}` : 'Nieuwe notitie'}>
      <div className="pa-vel-balk">
        <button type="button" className="ptd-tekstknop pa-vel-terug" onClick={opTerug}><ChevronLeft size={18} aria-hidden /> Notities</button>
        <span className="pa-vel-status" role="status" data-fout={status === 'fout' ? '' : undefined}>{STATUS[status]}</span>
        {notitie ? (
          <span className="pa-vel-knoppen">
            <button type="button" className="ptd-knop ptd-knop--klein" disabled={actie.bezig} onClick={() => void actie.doe('vastzetten', { id: notitie.id, vastgezet: !notitie.vastgezet })}>
              {notitie.vastgezet ? <PinOff aria-hidden size={16} /> : <Pin aria-hidden size={16} />} {notitie.vastgezet ? 'Losmaken' : 'Vastzetten'}
            </button>
            {magWeg ? (
              <BevestigKnop className="ptd-knop ptd-knop--klein pa-gevaar" label="Verwijderen" vraag="Deze notitie verwijderen? Dit kan niet terug." bevestig="Ja, verwijderen" bezig={actie.bezig} onBevestig={() => verwijder(notitie.id)} />
            ) : null}
          </span>
        ) : null}
      </div>
      {actie.fout ? <p className="ptd-fout" role="alert">{actie.fout}</p> : null}
      {fout ? (
        <p className="ptd-fout" role="alert">
          {fout.tekst} {fout.vast
            ? <button type="button" className="ptd-tekstknop" onClick={alsNieuw}>Bewaar mijn tekst als nieuwe notitie</button>
            : 'Je tekst staat hier nog; de app probeert het vanzelf opnieuw.'}
        </p>
      ) : null}
      <textarea
        ref={veld}
        className="pa-vel-tekst"
        value={tekst}
        onChange={(e) => { opTypen(); typ(e.target.value) }}
        onBlur={() => void bewaar()}
        maxLength={MAX_VEL}
        aria-label="Notitie, de eerste regel is de titel"
        placeholder="Begin met typen"
        spellCheck
      />
      <p className="pa-vel-voet">
        {notitie ? `Bijgewerkt ${opMoment(notitie.bijgewerktOp)}${notitie.door ? ` door ${notitie.door}` : ''}. ` : ''}Geen medische of andere gevoelige gegevens over personen.
      </p>
    </section>
  )
}
