'use client'

import { useEffect, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import { useSearchParams } from 'next/navigation'
import { Pin, SquarePen } from 'lucide-react'
import { PLEK_LABEL, groepeer, sorteer, voorbeeld, zoek, type Notitie, type Plek } from '@/lib/personeel/notities'
import { appPad } from '@/lib/personeel/paden'
import { opMoment } from '@/lib/personeel/taken-weergave'
import { Vel, type VelHandvat } from './Vel'

// Het notitieboek van een club, zoals Notities van Apple (opdracht Kane
// 31-12-2026, "aanklikken en meteen typen"): links de lijst, rechts het vel, op
// de telefoon een van de twee. Een tik opent het vel en zet de cursor er meteen
// in; dat gebeurt in de tik zelf, anders opent de iPhone het toetsenbord niet.
// Welke notitie open is staat in het adres, dus vorige en vernieuwen werken.

/** Een geopend vel. `id` is leeg tot een nieuw vel voor het eerst is opgeslagen. */
interface OpenVel { sleutel: string; id: string | null; mis: boolean }
interface Stand { vellen: readonly OpenVel[]; actief: string | null }

interface Props {
  notities: readonly Notitie[]
  plek: Plek
  magWeg: boolean
}

/** Dit vel vooraan; een vel dat al open was houdt zijn tekst. */
function openen(s: Stand, sleutel: string, id: string | null): Stand {
  const al = s.vellen.find((v) => v.sleutel === sleutel || (id !== null && v.id === id))
  return al ? { ...s, actief: al.sleutel } : { vellen: [...s.vellen, { sleutel, id, mis: false }], actief: sleutel }
}

function volgAdres(s: Stand, adres: URLSearchParams, bestaat: (id: string) => boolean): Stand {
  const id = adres.get('notitie')
  if (id && (bestaat(id) || s.vellen.some((v) => v.id === id))) return openen(s, id, id)
  if (adres.get('nieuw') !== '1') return s.actief === null ? s : { ...s, actief: null }
  const leeg = s.vellen.find((v) => v.sleutel === s.actief && v.id === null) ?? s.vellen.findLast((v) => v.id === null)
  return openen(s, leeg?.sleutel ?? `vers-${s.vellen.length}`, null)
}

export function Notitieboek({ notities, plek, magWeg }: Props) {
  const adres = useSearchParams()
  const [vraag, setVraag] = useState('')
  const lijst = sorteer(notities)
  const bestaat = (id: string) => notities.some((n) => n.id === id)
  const [stand, setStand] = useState<Stand>(() => volgAdres({ vellen: [], actief: null }, new URLSearchParams(adres?.toString()), bestaat))
  const handvatten = useRef(new Map<string, VelHandvat>())
  const nr = useRef(0)

  // Vorige, volgende of een link in het menu. Loopt het adres nog achter op een
  // tik van net, dan telt de tik.
  const bestaatRef = useRef(bestaat)
  useEffect(() => { bestaatRef.current = bestaat })
  useEffect(() => {
    const zoekdeel = new URLSearchParams(adres?.toString())
    if (zoekdeel.toString() !== new URLSearchParams(window.location.search).toString()) return
    setStand((s) => volgAdres(s, zoekdeel, bestaatRef.current))
  }, [adres])

  // Op de pc staat er altijd een vel open: het bovenste, of een leeg vel.
  const actief = stand.vellen.find((v) => v.sleutel === stand.actief) ?? null
  const boven = lijst[0]?.id ?? null
  const standaard: OpenVel = stand.vellen.find((v) => v.id !== null && v.id === boven) ?? { sleutel: boven ?? 'leeg', id: boven, mis: false }
  const open = actief ?? standaard
  const vellen = stand.vellen.some((v) => v.sleutel === open.sleutel) ? stand.vellen : [...stand.vellen, open]

  const naar = (zoekdeel: Record<string, string>, vervang = false) => {
    const pad = appPad('notities', plek, zoekdeel)
    if (vervang) window.history.replaceState(null, '', pad)
    else window.history.pushState(null, '', pad)
  }
  /** Het vorige vel bewaart zichzelf op de achtergrond; hier kun je meteen verder. */
  const wissel = (nieuw: (s: Stand) => Stand) => {
    void handvatten.current.get(open.sleutel)?.bewaar()
    flushSync(() => setStand(nieuw))
  }
  const naarNotitie = (sleutel: string, id: string | null) => {
    const al = vellen.find((v) => v.sleutel === sleutel || (id !== null && v.id === id))
    wissel((s) => openen(s, sleutel, id))
    handvatten.current.get(al?.sleutel ?? sleutel)?.focus()
    if (id !== null && id !== actief?.id) naar({ notitie: id })
    else if (id === null) naar({ nieuw: '1' })
  }
  const pas = (sleutel: string, deel: Partial<OpenVel>) => setStand((s) => (
    s.vellen.some((v) => v.sleutel === sleutel) ? { ...s, vellen: s.vellen.map((v) => (v.sleutel === sleutel ? { ...v, ...deel } : v)) } : s
  ))
  const terug = () => { wissel((s) => ({ ...s, actief: null })); naar({}) }

  const groepen = groepeer(zoek(lijst, vraag), new Date())
  const mis = stand.vellen.filter((v) => v.mis && v.sleutel !== open.sleutel)

  return (
    <div className="pa-notes" data-vel={actief ? '' : undefined}>
      <section className="pa-notes-lijst" aria-labelledby="pa-notes-kop">
        <div className="pa-notes-balk">
          <h1 id="pa-notes-kop">Notities <small>{PLEK_LABEL[plek]}</small></h1>
          <button type="button" className="pa-vel-icoon" aria-label="Nieuwe notitie" title="Nieuwe notitie" onClick={() => { nr.current += 1; naarNotitie(`nieuw-${nr.current}`, null) }}>
            <SquarePen size={22} aria-hidden />
          </button>
          <input className="ptd-invoer" type="search" value={vraag} onChange={(e) => setVraag(e.target.value)} placeholder="Zoeken" aria-label="Zoeken in notities" />
        </div>
        {mis.map((v) => (
          <p key={v.sleutel} className="ptd-fout" role="alert">
            {lijst.find((n) => n.id === v.id)?.titel ?? 'Je nieuwe notitie'} is nog niet opgeslagen.{' '}
            <button type="button" className="ptd-tekstknop" onClick={() => naarNotitie(v.sleutel, v.id)}>Openen</button>
          </p>
        ))}
        {groepen.length === 0 ? <p className="ptd-hint">{vraag ? `Niets gevonden met "${vraag}".` : 'Nog geen notities.'}</p> : groepen.map((g) => (
          <div key={g.kop} className="pa-notes-groep">
            <h2>{g.kop}</h2>
            <ul>
              {g.notities.map((n) => (
                <li key={n.id}>
                  <button type="button" className="pa-notes-rij" aria-current={n.id === open.id ? 'true' : undefined} onClick={() => naarNotitie(n.id, n.id)}>
                    <strong>{n.vastgezet ? <Pin aria-hidden size={13} /> : null}{n.titel}</strong>
                    <span>{opMoment(n.bijgewerktOp)}{n.inhoud ? ` · ${voorbeeld(n.inhoud, 70)}` : ''}</span>
                  </button>
                </li>
              ))}
            </ul>
          </div>
        ))}
        <p className="pa-notes-voet">Geen medische of andere gevoelige gegevens over personen.</p>
      </section>
      {vellen.map((v) => (
        <Vel
          key={v.sleutel}
          ref={(h) => { if (h) handvatten.current.set(v.sleutel, h); else handvatten.current.delete(v.sleutel) }}
          notitie={lijst.find((n) => n.id === v.id) ?? null}
          plek={plek}
          magWeg={magWeg}
          inBeeld={v.sleutel === open.sleutel}
          opBezig={() => {
            if (stand.actief === v.sleutel) return
            setStand((s) => openen(s, v.sleutel, v.id))
            naar(v.id ? { notitie: v.id } : { nieuw: '1' }, true)
          }}
          opGemaakt={(id) => {
            pas(v.sleutel, { id })
            if (new URLSearchParams(window.location.search).get('nieuw') === '1' && handvatten.current.has(v.sleutel) && open.sleutel === v.sleutel) naar({ notitie: id }, true)
          }}
          opMis={(m) => pas(v.sleutel, { mis: m })}
          opTerug={terug}
          opWeg={() => {
            setStand((s) => ({ vellen: s.vellen.filter((x) => x.sleutel !== v.sleutel), actief: s.actief === v.sleutel ? null : s.actief }))
            naar({}, true)
          }}
        />
      ))}
    </div>
  )
}
