'use client'

import { useState } from 'react'
import { PT_DOMEIN } from '@/lib/fit-factory/domein'
import type { EigenaarRij } from '@/lib/lifeos/pt-dashboard/team-overzicht'
import { Foutmelding } from '@/components/lifeos/os/Foutmelding'
import { haalJson, leesNiets } from '@/lib/lifeos/api/http'
import { clubsLabel } from '@/lib/lifeos/pt-dashboard/clubs'
import { ClubmanagerFormulier } from './ClubmanagerFormulier'
import { ClubmanagerEmail } from './ClubmanagerEmail'

// Wie in de PT-app meekijkt (alleen lezen): eigenaren (het hele team) en
// clubmanagers (een club). Per persoon de link, de stand van het wachtwoord en
// het e-mailadres: daar komt de link om een wachtwoord te kiezen of te resetten
// (ze vragen hem zelf aan op hun pagina). Clubmanagers voeg je hier toe en stop je hier.

const PIN = { geen: 'Nog geen wachtwoord', wacht: 'Nog geen wachtwoord', actief: 'Wachtwoord actief' } as const

export function EigenaarToegang({ eigenaren, onVernieuw }: { eigenaren: readonly EigenaarRij[]; onVernieuw: () => Promise<void> }) {
  const [bezig, setBezig] = useState<string | null>(null)
  const [fout, setFout] = useState<string | null>(null)

  async function stop(e: EigenaarRij) {
    if (!window.confirm(`${e.naam} stoppen als clubmanager? De link werkt dan niet meer en alle toestellen worden uitgelogd.`)) return
    setBezig(e.id)
    setFout(null)
    const uit = await haalJson('/api/lifeos/pt-app/clubmanagers', leesNiets, { method: 'DELETE', body: JSON.stringify({ persoonId: e.id }) })
    setBezig(null)
    if (!uit.ok) setFout(uit.fout)
    else await onVernieuw()
  }

  return (
    <section className="ptd-sectie" aria-labelledby="eigenaren-kop">
      <div className="ptd-sectiekop">
        <h2 id="eigenaren-kop">Eigenaren &amp; clubmanagers</h2>
        <span>kijken mee in de PT-app, alleen lezen</span>
      </div>
      {eigenaren.length === 0 ? <p className="ptd-leeg">Nog niemand.</p> : null}
      <ul className="ptd-lijst">
        {eigenaren.map((e) => (
          <li key={e.id} className="ptd-rij">
            <div className="ptd-rij-kop">
              <span className="ptd-naam">
                {e.naam}
                <span className="ptd-zacht"> · {e.rol === 'clubmanager' && e.clubs.length > 0 ? `clubmanager ${clubsLabel(e.clubs)}` : 'eigenaar'}</span>
              </span>
              <span className={e.pinStatus === 'actief' ? 'ptd-badge ptd-badge--accent' : 'ptd-badge'}>
                {PIN[e.pinStatus]}
              </span>
            </div>
            <p className="ptd-meta">
              <span>{PT_DOMEIN}/{e.code}</span>
              {e.email ? null : <span>Vul een e-mailadres in, anders kan {e.naam} geen wachtwoord kiezen</span>}
            </p>
            <ClubmanagerEmail persoonId={e.id} naam={e.naam} begin={e.email} onOpgeslagen={onVernieuw} />
            {e.rol === 'clubmanager' ? (
              <div className="ptd-acties ptd-acties--rij">
                <button type="button" className="ptd-knop ptd-knop--klein ptd-knop--gevaar ptd-rechts" disabled={bezig !== null} onClick={() => void stop(e)}>Stoppen</button>
              </div>
            ) : null}
          </li>
        ))}
      </ul>
      <ClubmanagerFormulier onToegevoegd={onVernieuw} />
      {fout ? <Foutmelding bericht={fout} /> : null}
    </section>
  )
}
