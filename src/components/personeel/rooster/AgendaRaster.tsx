'use client'

import { useRef, useState, type CSSProperties, type MouseEvent } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { feestdagOp } from '@/lib/personeel/feestdagen'
import { zelfdeVak, type SleepSoort, type Vak } from '@/lib/personeel/slepen'
import { dagDatum, minutenNaarTijd, tijdNaarMinuten } from '@/lib/personeel/tijd'
import { plaats, positie } from '@/lib/personeel/tijdlijn'
import { useActie } from '../useActie'
import type { Blok } from './agenda-blok'
import { useSlepen } from './useSlepen'

// Het raster van de weekagenda, zoals Google Agenda (opdracht Kane 31-12-2026).
// Wie plant sleept een dienst naar een andere dag of tijd, trekt de onderkant
// langer of korter, en trekt in een lege plek een nieuwe dienst. Klikken blijft
// werken: op een dienst om te wijzigen, op een lege plek voor een nieuwe.

interface Props {
  dagen: readonly { dag: string; label: string; nieuwHref?: string }[]
  blokken: readonly Blok[]
  bereik: { van: number; tot: number }
  vandaag: string
}

interface Verzet { id: string; vak: Vak; bij: readonly Blok[] }
interface Klaar { tekst: string; id: string; terug: Vak }

const HALF_UUR = 30
const vakVan = (b: Blok): Vak => ({ dag: b.dag, begin: tijdNaarMinuten(b.begin), eind: tijdNaarMinuten(b.eind) })
const opVak = (b: Blok, v: Vak): Blok => ({ ...b, dag: v.dag, begin: minutenNaarTijd(v.begin), eind: minutenNaarTijd(v.eind) })
const tijden = (v: Vak) => `${minutenNaarTijd(v.begin)} tot ${minutenNaarTijd(v.eind)}`

export function AgendaRaster({ dagen, blokken, bereik, vandaag }: Props) {
  const router = useRouter()
  const ref = useRef<HTMLDivElement>(null)
  const { doe, bezig, fout, setFout } = useActie('rooster')
  // Meteen op de nieuwe plek laten zien; zodra de server nieuwe blokken stuurt tellen die.
  const [verzet, setVerzet] = useState<Verzet | null>(null)
  const [klaar, setKlaar] = useState<Klaar | null>(null)
  const [spook, setSpook] = useState<{ dag: string; begin: number } | null>(null)
  const plant = dagen.some((d) => d.nieuwHref)
  const nu = verzet?.bij === blokken ? blokken.map((b) => (b.id === verzet.id ? opVak(b, verzet.vak) : b)) : blokken

  async function verplaats(blok: Blok, vak: Vak, terug: boolean) {
    if (!blok.dienst) return
    const oud = vakVan(blok)
    setKlaar(null)
    setVerzet({ id: blok.id, vak, bij: blokken })
    const gelukt = await doe('wijzig', {
      id: blok.dienst.id, vestiging: blok.dienst.vestiging, medewerkerId: blok.dienst.medewerkerId, notitie: blok.dienst.notitie,
      datum: vak.dag, begin: minutenNaarTijd(vak.begin), eind: minutenNaarTijd(vak.eind),
    })
    if (!gelukt) setVerzet(null)
    else setKlaar(terug ? null : { tekst: `${blok.titel}: ${dagDatum(vak.dag)}, ${tijden(vak)}.`, id: blok.id, terug: oud })
  }

  function opKlaar(soort: SleepSoort, id: string | null, vak: Vak) {
    setSpook(null)
    if (soort === 'nieuw') {
      const href = dagen.find((d) => d.dag === vak.dag)?.nieuwHref
      if (href) router.push(`${href}&begin=${minutenNaarTijd(vak.begin)}&eind=${minutenNaarTijd(vak.eind)}`)
      return
    }
    const blok = nu.find((b) => b.id === id)
    if (!blok || zelfdeVak(vakVan(blok), vak)) return
    if (blok.vast) { setKlaar(null); setFout(blok.vast) } else void verplaats(blok, vak, false)
  }

  const slepen = useSlepen({ raster: ref, bereik, opKlaar })
  const { beeld } = slepen
  const gesleept = beeld ? nu.find((b) => b.id === beeld.id) : undefined
  const terugBlok = klaar ? nu.find((b) => b.id === klaar.id) : undefined

  function halfUur(e: MouseEvent<HTMLElement>): number {
    const r = e.currentTarget.getBoundingClientRect()
    const totaal = (bereik.tot - bereik.van) * 60
    const ruw = Math.floor((((e.clientY - r.top) / r.height) * totaal) / HALF_UUR) * HALF_UUR
    return bereik.van * 60 + Math.max(0, Math.min(totaal - HALF_UUR, ruw))
  }
  const vlak = (begin: number, eind: number): CSSProperties => {
    const p = positie(minutenNaarTijd(begin), minutenNaarTijd(eind), bereik)
    return { top: `${p.boven}%`, height: `${p.hoogte}%` }
  }

  return (
    <>
      <div ref={ref} className="pa-agenda-rij pa-agenda-raster" data-sleept={beeld?.soort} aria-busy={bezig || undefined} {...(plant ? slepen.raster : {})}>
        <ol className="pa-agenda-uren" aria-hidden>
          {Array.from({ length: bereik.tot - bereik.van }, (_, i) => <li key={i}>{String(bereik.van + i).padStart(2, '0')}:00</li>)}
        </ol>
        {dagen.map(({ dag, label, nieuwHref }) => {
          const hier = nu.filter((b) => b.dag === dag)
          const plekken = plaats(hier)
          return (
            <ul key={dag} data-dag={dag} className={`pa-agenda-dag${dag === vandaag ? ' pa-agenda-dag--nu' : ''}${feestdagOp(dag) ? ' pa-agenda-dag--feest' : ''}`} aria-label={label}>
              {nieuwHref ? (
                <li className="pa-agenda-kliklaag" aria-hidden>
                  <div className="pa-agenda-klik"
                    onPointerDown={(e) => slepen.pak(e, 'nieuw', null, null)}
                    onMouseMove={(e) => setSpook({ dag, begin: halfUur(e) })}
                    onMouseLeave={() => setSpook(null)}
                    onClick={(e) => router.push(`${nieuwHref}&begin=${minutenNaarTijd(halfUur(e))}`)}>
                    {spook?.dag === dag && !beeld ? <span className="pa-agenda-spook" style={vlak(spook.begin, spook.begin + HALF_UUR)}>+ {minutenNaarTijd(spook.begin)}</span> : null}
                  </div>
                </li>
              ) : null}
              {hier.map((b) => {
                const plek = plekken.get(b.id) ?? { kolom: 0, kolommen: 1 }
                const style = { ...vlak(tijdNaarMinuten(b.begin), tijdNaarMinuten(b.eind)), left: `${(plek.kolom / plek.kolommen) * 100}%`, width: `calc(${100 / plek.kolommen}% - 3px)` }
                const pak = b.dienst && !bezig ? b : null
                return (
                  <li key={b.id} className={`pa-blok ${b.klasse}`} style={style} data-weg={gesleept?.id === b.id ? '' : undefined} title={`${b.titel}, ${b.begin} tot ${b.eind}${b.sub ? `, ${b.sub}` : ''}`}>
                    {b.href ? <Link className="pa-blok-link" draggable={false} href={b.href} aria-label={`${b.titel}, ${b.begin} tot ${b.eind} wijzigen`} onPointerDown={(e) => { if (pak) slepen.pak(e, 'verplaats', b.id, vakVan(b)) }} /> : null}
                    <strong>{b.titel}</strong>
                    <span>{b.begin} tot {b.eind}</span>
                    {b.sub ? <small>{b.sub}</small> : null}
                    {b.dienst && !b.vast ? <i className="pa-blok-rek" aria-hidden onPointerDown={(e) => { if (pak) slepen.pak(e, 'rek', b.id, vakVan(b)) }} /> : null}
                  </li>
                )
              })}
              {beeld?.vak.dag === dag ? (
                <li className={`pa-blok pa-blok--sleep ${gesleept?.klasse ?? ''}`} style={{ ...vlak(beeld.vak.begin, beeld.vak.eind), left: 0, width: 'calc(100% - 3px)' }} aria-hidden>
                  <strong>{gesleept?.titel ?? 'Nieuwe dienst'}</strong>
                  <span>{tijden(beeld.vak)}</span>
                </li>
              ) : null}
            </ul>
          )
        })}
      </div>
      {plant ? (
        <p className="pa-agenda-melding" role="status">
          {fout ? <span className="ptd-fout">{fout}</span> : klaar && terugBlok ? (
            <>{klaar.tekst} <button type="button" className="ptd-tekstknop" disabled={bezig} onClick={() => void verplaats(terugBlok, klaar.terug, true)}>Ongedaan maken</button></>
          ) : 'Sleep een dienst om te verplaatsen, trek aan de onderkant voor langer of korter, of trek in een lege plek een nieuwe.'}
        </p>
      ) : null}
    </>
  )
}
