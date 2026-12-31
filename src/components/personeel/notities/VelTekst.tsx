'use client'

import { useImperativeHandle, useRef, type KeyboardEvent, type Ref } from 'react'
import { flushSync } from 'react-dom'
import { MAX_VEL, plakVel, splitsVel } from '@/lib/personeel/notities'

// De tekst van een notitie: een doorlopend vel waarvan de eerste regel groot
// staat (de titel), zoals Notities van Apple. Het zijn twee velden, maar Enter,
// Backspace, de pijltjes en plakken lopen gewoon door van het een in het ander.

export interface TekstHandvat { focus: () => void }

interface Props {
  tekst: string
  typ: (tekst: string) => void
  opFocus: () => void
  opBlur: () => void
  ref: Ref<TekstHandvat>
}

export function VelTekst({ tekst, typ, opFocus, opBlur, ref }: Props) {
  const titel = useRef<HTMLTextAreaElement>(null)
  const rest = useRef<HTMLTextAreaElement>(null)
  const vel = splitsVel(tekst)

  /** Zet de cursor op een plek in de hele tekst. */
  function cursor(plek: number, hele: string) {
    const grens = hele.indexOf('\n')
    const inTitel = grens < 0 || plek <= grens
    const veld = inTitel ? titel.current : rest.current
    const hier = inTitel ? plek : plek - grens - 1
    veld?.focus()
    veld?.setSelectionRange(hier, hier)
  }
  useImperativeHandle(ref, () => ({ focus: () => cursor(tekst.length, tekst) }))

  function zet(nieuw: string, plek: number) {
    flushSync(() => typ(nieuw))
    cursor(plek, nieuw)
  }

  function titelToets(e: KeyboardEvent<HTMLTextAreaElement>) {
    const v = e.currentTarget
    const aanHetEind = v.selectionStart === v.value.length && v.selectionEnd === v.value.length
    if (e.shiftKey || !aanHetEind || rest.current === null || (e.key !== 'ArrowDown' && e.key !== 'ArrowRight')) return
    e.preventDefault()
    rest.current.focus()
    rest.current.setSelectionRange(0, 0)
  }

  function restToets(e: KeyboardEvent<HTMLTextAreaElement>) {
    const v = e.currentTarget
    if (e.shiftKey || v.selectionStart !== 0 || v.selectionEnd !== 0) return
    if (e.key === 'Backspace') {
      e.preventDefault()
      zet(vel.titel + vel.rest, vel.titel.length)
    } else if (e.key === 'ArrowUp' || e.key === 'ArrowLeft') {
      e.preventDefault()
      cursor(vel.titel.length, tekst)
    }
  }

  return (
    <div className="pa-vel-tekst" onFocus={opFocus} onBlur={opBlur}>
      <div className="pa-vel-groei pa-vel-titel" data-tekst={vel.titel}>
        <textarea
          ref={titel}
          rows={1}
          value={vel.titel}
          onChange={(e) => {
            const nieuw = plakVel(e.target.value, vel.rest)
            const plek = e.target.selectionStart
            if (e.target.value.includes('\n')) zet(nieuw, plek)
            else typ(nieuw)
          }}
          onKeyDown={titelToets}
          maxLength={MAX_VEL - vel.rest.length - 1}
          aria-label="Titel, de eerste regel van de notitie"
          placeholder="Titel"
          spellCheck
        />
      </div>
      <div className="pa-vel-groei pa-vel-rest" data-tekst={vel.rest}>
        <textarea
          ref={rest}
          rows={1}
          value={vel.rest}
          onChange={(e) => typ(`${vel.titel}\n${e.target.value}`)}
          onKeyDown={restToets}
          maxLength={MAX_VEL - vel.titel.length - 1}
          aria-label="Tekst van de notitie"
          spellCheck
        />
      </div>
    </div>
  )
}
