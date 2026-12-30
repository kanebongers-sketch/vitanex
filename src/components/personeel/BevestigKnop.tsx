'use client'

import { useEffect, useId, useRef, useState, type KeyboardEvent } from 'react'

// Een knop die eerst vraagt: "Weet je het zeker?" op dezelfde plek, zonder
// pop-up van de browser. De focus gaat naar Annuleer (een dubbele tik doet dus
// nooit iets) en een schermlezer leest daarbij de vraag voor als naam van de
// groep. Escape annuleert en daarna staat de focus weer op de knop.

interface Props {
  label: string
  vraag: string
  bevestig: string
  onBevestig: () => Promise<unknown> | void
  bezig?: boolean
  className?: string
}

export function BevestigKnop({ label, vraag, bevestig, onBevestig, bezig = false, className = 'ptd-chip' }: Props) {
  const [open, setOpen] = useState(false)
  const [loopt, setLoopt] = useState(false)
  const vraagId = useId()
  const knop = useRef<HTMLButtonElement>(null)
  const annuleer = useRef<HTMLButtonElement>(null)
  const wasOpen = useRef(false)
  const dicht = bezig || loopt

  useEffect(() => {
    if (open) annuleer.current?.focus()
    else if (wasOpen.current) knop.current?.focus()
    wasOpen.current = open
  }, [open])

  async function voerUit() {
    if (dicht) return
    setLoopt(true)
    try {
      await onBevestig()
    } finally {
      setLoopt(false)
      setOpen(false)
    }
  }

  function toets(e: KeyboardEvent) {
    if (e.key !== 'Escape' || dicht) return
    e.stopPropagation()
    setOpen(false)
  }

  if (!open) {
    return <button ref={knop} type="button" className={className} aria-disabled={dicht || undefined} onClick={() => { if (!dicht) setOpen(true) }}>{label}</button>
  }
  return (
    <span className="pa-bevestig" role="group" aria-labelledby={vraagId} aria-busy={dicht} onKeyDown={toets}>
      <span id={vraagId} className="pa-bevestig-vraag">{vraag}</span>
      <span className="sr-only" role="status">{dicht ? 'Bezig' : ''}</span>
      <span className="pa-bevestig-knoppen">
        <button ref={annuleer} type="button" className="ptd-chip" aria-disabled={dicht || undefined} onClick={() => { if (!dicht) setOpen(false) }}>Annuleer</button>
        <button type="button" className="ptd-chip pa-bevestig-ja" aria-disabled={dicht || undefined} onClick={() => void voerUit()}>{dicht ? 'Bezig' : bevestig}</button>
      </span>
    </span>
  )
}
