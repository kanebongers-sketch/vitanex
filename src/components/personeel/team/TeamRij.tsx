'use client'

import { useState } from 'react'
import { MEDEWERKER_LAAG_LABEL, type MedewerkerLaag } from '@/lib/personeel/invoer'
import type { Medewerker } from '@/lib/personeel/rooster-opslag'
import { VESTIGING_LABEL, type Vestiging } from '@/lib/personeel/vestigingen'
import { MedewerkerFormulier } from '../inrichten/MedewerkerFormulier'
import { AccountKnop } from './AccountKnop'
import { WegKnop } from '../inrichten/WegKnop'

// Een medewerker in de lijst: naam, functie, vestigingen en contact. Met
// wijzigen klapt het formulier open; uit dienst zet geplande diensten open.

interface Props {
  m: Medewerker
  magWijzigen: boolean
  /** Uitnodigen om in te loggen; undefined = niet tonen. */
  account?: { heeftWachtwoord: boolean }
  /** Clubmanager: vaste vestiging en beperkte functies. */
  vast?: Vestiging
  lagen?: readonly MedewerkerLaag[]
  /** Clubmanager: e-mailadres en functie wijzigt hier alleen de regiomanager. */
  inlogVast?: boolean
}

export function TeamRij({ m, magWijzigen, account, vast, lagen, inlogVast }: Props) {
  const [open, setOpen] = useState(false)
  if (open) return <li><MedewerkerFormulier vestiging={null} bestaand={m} klaarMet={() => setOpen(false)} vast={vast} lagen={inlogVast ? [m.laag] : lagen} inlogVast={inlogVast} /></li>
  const waar = m.laag === 'eigenaar' ? 'Alle vestigingen' : m.vestigingen.length > 0 ? m.vestigingen.map((v) => VESTIGING_LABEL[v]).join(', ') : 'Nog geen vestiging'
  return (
    <li className={`pa-mens pa-kleur-${m.kleur}`}>
      <span className="pa-mens-stip" aria-hidden />
      <div className="pa-mens-tekst">
        <strong>{m.naam}</strong>
        <span>{MEDEWERKER_LAAG_LABEL[m.laag]} · <span className={m.vestigingen.length === 0 && m.laag !== 'eigenaar' ? 'pa-status-open' : undefined}>{waar}</span></span>
        <small>
          {[m.email, m.telefoon, m.contracturen !== null ? `${m.contracturen} uur per week` : null].filter(Boolean).join(' · ') || 'Geen contactgegevens'}
          {m.ptApp ? <span className="pa-label">PT-app</span> : null}
        </small>
      </div>
      {magWijzigen ? (
        <div className="pa-mens-acties">
          <button type="button" className="ptd-knop ptd-knop--klein" onClick={() => setOpen(true)}>Wijzigen</button>
          {account && m.email ? <AccountKnop wie={{ id: m.id }} naam={m.naam} heeftWachtwoord={account.heeftWachtwoord} /> : null}
          <WegKnop onderdeel="team" actie="uitDienst" id={m.id} label="Uit dienst" vraag={`${m.naam} uit dienst zetten? Geplande diensten vanaf vandaag worden open.`} />
        </div>
      ) : null}
    </li>
  )
}
