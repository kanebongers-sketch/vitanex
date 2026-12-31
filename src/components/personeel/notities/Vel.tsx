'use client'

import { useEffect, useImperativeHandle, useRef, type Ref } from 'react'
import { ChevronLeft, Pin, PinOff } from 'lucide-react'
import type { Notitie, Plek } from '@/lib/personeel/notities'
import { opMoment } from '@/lib/personeel/taken-weergave'
import { BevestigKnop } from '../BevestigKnop'
import { useActie } from '../useActie'
import { VelTekst, type TekstHandvat } from './VelTekst'
import { useVel, type VelStatus } from './useVel'

// Het open vel, zoals Notities van Apple: aanklikken en typen. De eerste regel
// is de titel in de lijst. Geen knop Opslaan; bovenin staat of het bewaard is.
// Een vel dat je verlaat blijft op de achtergrond bestaan en slaat zichzelf op.

const STATUS: Record<VelStatus, string> = {
  rust: '', typt: '', bezig: 'Opslaan…', bewaard: 'Opgeslagen', leeg: '', fout: 'Niet opgeslagen',
}

export interface VelHandvat extends TekstHandvat { bewaar: () => Promise<boolean> }

interface Props {
  notitie: Notitie | null
  plek: Plek
  magWeg: boolean
  inBeeld: boolean
  opGemaakt: (id: string) => void
  /** Iemand is hier bezig: het boek houdt dit vel vast, ook als de lijst verandert. */
  opBezig: () => void
  /** Het opslaan lukt niet (true) of weer wel (false). */
  opMis: (mis: boolean) => void
  opTerug: () => void
  opWeg: () => void
  ref: Ref<VelHandvat>
}

export function Vel({ notitie, plek, magWeg, inBeeld, opGemaakt, opBezig, opMis, opTerug, opWeg, ref }: Props) {
  const { tekst, status, fout, typ, bewaar, alsNieuw, vergeet } = useVel({ notitie, plek, opGemaakt })
  const actie = useActie('notities')
  const veld = useRef<TekstHandvat>(null)
  useImperativeHandle(ref, () => ({ bewaar, focus: () => veld.current?.focus() }), [bewaar])

  const mis = fout !== null
  const meld = useRef(opMis)
  useEffect(() => { meld.current = opMis }, [opMis])
  useEffect(() => { meld.current(mis) }, [mis])

  async function verwijder(id: string) {
    if (!(await actie.doe('weg', { id }))) return
    vergeet()
    opWeg()
  }

  return (
    <section className="pa-vel" aria-label={notitie ? `Notitie ${notitie.titel}` : 'Nieuwe notitie'} hidden={!inBeeld}>
      <div className="pa-vel-balk">
        <button type="button" className="ptd-tekstknop pa-vel-terug" onClick={opTerug}><ChevronLeft size={20} aria-hidden /> Notities</button>
        <span className="pa-vel-status" role="status" data-fout={status === 'fout' ? '' : undefined}>
          {status === 'leeg' && notitie ? 'Een leeg vel wordt niet opgeslagen' : STATUS[status]}
        </span>
        {notitie ? (
          <span className="pa-vel-knoppen">
            <button type="button" className="pa-vel-icoon" disabled={actie.bezig} aria-label={notitie.vastgezet ? 'Losmaken' : 'Vastzetten'} title={notitie.vastgezet ? 'Losmaken' : 'Vastzetten'}
              onClick={() => void actie.doe('vastzetten', { id: notitie.id, vastgezet: !notitie.vastgezet })}>
              {notitie.vastgezet ? <PinOff aria-hidden size={19} /> : <Pin aria-hidden size={19} />}
            </button>
            {magWeg ? (
              <BevestigKnop className="ptd-tekstknop pa-vel-weg" label="Verwijderen" vraag="Deze notitie verwijderen? Dit kan niet terug." bevestig="Ja, verwijderen" bezig={actie.bezig} onBevestig={() => verwijder(notitie.id)} />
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
      {notitie ? <p className="pa-vel-datum">{opMoment(notitie.bijgewerktOp)}{notitie.door ? ` · ${notitie.door}` : ''}</p> : null}
      <VelTekst ref={veld} tekst={tekst} typ={typ} opFocus={opBezig} opBlur={() => void bewaar()} />
    </section>
  )
}
