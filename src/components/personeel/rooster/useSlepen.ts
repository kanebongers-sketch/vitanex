'use client'

import { useEffect, useRef, useState, type PointerEvent, type RefObject } from 'react'
import { sleepNaar, type Greep, type SleepSoort, type Vak } from '@/lib/personeel/slepen'

// Slepen met de muis of een pen in de weekagenda. Met een vinger niet: daar is
// het scrollen, en tikken opent gewoon de dienst. Pas na een paar pixels is het
// slepen; anders blijft het een klik. Escape breekt af.

const DREMPEL = 4

interface Bezig extends Greep { id: string | null; x: number; y: number; bewogen: boolean }

interface Opties {
  raster: RefObject<HTMLElement | null>
  bereik: { van: number; tot: number }
  opKlaar: (soort: SleepSoort, id: string | null, vak: Vak) => void
}

export function useSlepen({ raster, bereik, opKlaar }: Opties) {
  const bezig = useRef<Bezig | null>(null)
  const sleepte = useRef(false)
  const [beeld, setBeeld] = useState<{ soort: SleepSoort; id: string | null; vak: Vak } | null>(null)

  /** De dagkolom en minuut onder de muis; buiten het raster telt de dichtstbijzijnde. */
  function plek(x: number, y: number): { dag: string; minuut: number } | null {
    const kolommen = [...(raster.current?.querySelectorAll<HTMLElement>('[data-dag]') ?? [])]
    const kolom = kolommen.find((k) => x < k.getBoundingClientRect().right) ?? kolommen.at(-1)
    if (!kolom?.dataset.dag) return null
    const r = kolom.getBoundingClientRect()
    return { dag: kolom.dataset.dag, minuut: bereik.van * 60 + ((y - r.top) / r.height) * (bereik.tot - bereik.van) * 60 }
  }

  function stop() {
    bezig.current = null
    setBeeld(null)
  }

  function pak(e: PointerEvent<HTMLElement>, soort: SleepSoort, id: string | null, van: Vak | null) {
    sleepte.current = false
    if (e.button !== 0 || e.pointerType === 'touch') return
    const p = plek(e.clientX, e.clientY)
    if (!p) return
    bezig.current = { soort, id, van: van ?? { dag: p.dag, begin: 0, eind: 0 }, start: p.minuut, x: e.clientX, y: e.clientY, bewogen: false }
  }

  function beweeg(e: PointerEvent<HTMLElement>) {
    const b = bezig.current
    if (!b) return
    if (!b.bewogen) {
      if (Math.hypot(e.clientX - b.x, e.clientY - b.y) < DREMPEL) return
      b.bewogen = true
      sleepte.current = true
      raster.current?.setPointerCapture(e.pointerId)
    }
    const p = plek(e.clientX, e.clientY)
    if (p) setBeeld({ soort: b.soort, id: b.id, vak: sleepNaar(b, p, bereik) })
  }

  function los(e: PointerEvent<HTMLElement>) {
    const b = bezig.current
    const p = b?.bewogen ? plek(e.clientX, e.clientY) : null
    stop()
    if (b && p) opKlaar(b.soort, b.id, sleepNaar(b, p, bereik))
  }

  const sleept = beeld !== null
  useEffect(() => {
    if (!sleept) return
    const toets = (e: KeyboardEvent) => { if (e.key === 'Escape') stop() }
    window.addEventListener('keydown', toets)
    return () => window.removeEventListener('keydown', toets)
  }, [sleept])

  return {
    beeld,
    pak,
    /** Op het raster zelf. De klik die na het slepen komt mag niets openen. */
    raster: {
      onPointerMove: beweeg,
      onPointerUp: los,
      onPointerCancel: stop,
      onClickCapture: (e: { preventDefault: () => void; stopPropagation: () => void }) => {
        if (!sleepte.current) return
        sleepte.current = false
        e.preventDefault()
        e.stopPropagation()
      },
    },
  }
}
