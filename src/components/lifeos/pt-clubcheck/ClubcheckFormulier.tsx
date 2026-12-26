'use client'

import { useState, type FormEvent } from 'react'
import { useRouter } from 'next/navigation'
import { haalJson, isObject, leesNiets, tekstOfNull } from '@/lib/lifeos/api/http'
import { CLUBS, CLUB_LABEL, type Club } from '@/lib/lifeos/pt-dashboard/clubs'
import { MAX_NOTITIE, MAX_OPMERKING, PUNTEN, cijferVan, type ClubCheck, type Punt } from '@/lib/lifeos/pt-dashboard/clubcheck'
import { Foutmelding } from '@/components/lifeos/os/Foutmelding'
import { ScoreKiezer } from './ScoreKiezer'

// Club check invullen of aanpassen (alleen Kane; de API is de founder-API).
// Op de telefoon in de club: club kiezen, per punt een tik op 1 tot 10 en waar
// nodig een korte opmerking. Een punt dat je niet kon beoordelen laat je leeg.

const leesId = (r: unknown): string | null => (isObject(r) ? tekstOfNull(r.id) : null)

interface Props {
  basis: string
  vandaag: string
  bestaand?: ClubCheck
}

export function ClubcheckFormulier({ basis, vandaag, bestaand }: Props) {
  const router = useRouter()
  const [club, setClub] = useState<Club | null>(bestaand?.club ?? null)
  const [datum, setDatum] = useState(bestaand?.datum ?? vandaag)
  const [scores, setScores] = useState<Partial<Record<Punt, number>>>(bestaand?.scores ?? {})
  const [opmerkingen, setOpmerkingen] = useState<Partial<Record<Punt, string>>>(bestaand?.opmerkingen ?? {})
  const [notitie, setNotitie] = useState(bestaand?.notitie ?? '')
  const [bezig, setBezig] = useState(false)
  const [fout, setFout] = useState<string | null>(null)
  const cijfer = cijferVan({ scores })
  const aantal = Object.keys(scores).length

  const zetScore = (p: Punt, s: number | null) =>
    setScores((nu) => {
      const kopie = { ...nu }
      if (s === null) delete kopie[p]
      else kopie[p] = s
      return kopie
    })

  async function opslaan(e: FormEvent) {
    e.preventDefault()
    if (bezig) return
    if (!club) return setFout('Kies een club.')
    if (aantal === 0) return setFout('Geef minstens een punt een score.')
    setBezig(true)
    setFout(null)
    const body = JSON.stringify({ ...(bestaand ? { id: bestaand.id } : {}), club, datum, scores, opmerkingen, notitie })
    const uit = await haalJson('/api/lifeos/pt-clubcheck', leesId, { method: bestaand ? 'PUT' : 'POST', body })
    setBezig(false)
    if (!uit.ok) return setFout(uit.fout)
    router.push(`${basis}/${uit.waarde}`)
    router.refresh()
  }

  async function verwijder() {
    if (!bestaand || bezig || !window.confirm('Deze club check verwijderen? Dat kan niet ongedaan worden.')) return
    setBezig(true)
    const uit = await haalJson('/api/lifeos/pt-clubcheck', leesNiets, { method: 'DELETE', body: JSON.stringify({ id: bestaand.id }) })
    setBezig(false)
    if (!uit.ok) return setFout(uit.fout)
    router.push(basis)
    router.refresh()
  }

  return (
    <form className="ptd-form ccx-form" onSubmit={(e) => void opslaan(e)} aria-labelledby="ccx-kop">
      <h2 id="ccx-kop" className="sr-only">{bestaand ? 'Club check aanpassen' : 'Nieuwe club check'}</h2>
      <fieldset className="ptd-veld">
        <legend>Club *</legend>
        <div className="ptd-filters">
          {CLUBS.map((c) => (
            <button key={c} type="button" className="ptd-chip" aria-pressed={club === c} onClick={() => setClub(c)}>{CLUB_LABEL[c]}</button>
          ))}
        </div>
      </fieldset>
      <div className="ptd-veld ccx-datum">
        <label htmlFor="ccx-datum">Datum bezoek *</label>
        <input id="ccx-datum" className="ptd-invoer" type="date" max={vandaag} value={datum} onChange={(e) => setDatum(e.target.value)} required />
      </div>

      <ol className="ccx-punten">
        {PUNTEN.map((p, i) => (
          <li key={p.sleutel} className="ccx-punt">
            <div className="ccx-punt-kop">
              <span className="ccx-nr" aria-hidden>{i + 1}</span>
              <span>
                <strong>{p.label}</strong>
                <span className="ccx-uitleg">{p.uitleg}</span>
              </span>
              <span className="ccx-gekozen" aria-hidden>{scores[p.sleutel] ?? '–'}</span>
            </div>
            <ScoreKiezer naam={`ccx-${p.sleutel}`} label={p.label} waarde={scores[p.sleutel] ?? null} onKies={(s) => zetScore(p.sleutel, s)} />
            <input
              className="ptd-invoer ccx-opmerking"
              aria-label={`Opmerking bij ${p.label}`}
              placeholder="Opmerking (niet verplicht)"
              maxLength={MAX_OPMERKING}
              value={opmerkingen[p.sleutel] ?? ''}
              onChange={(e) => setOpmerkingen((nu) => ({ ...nu, [p.sleutel]: e.target.value }))}
            />
          </li>
        ))}
      </ol>

      <div className="ptd-veld">
        <label htmlFor="ccx-notitie">Algemene notitie</label>
        <textarea id="ccx-notitie" className="ptd-invoer" rows={3} maxLength={MAX_NOTITIE} value={notitie} onChange={(e) => setNotitie(e.target.value)} />
      </div>

      <div className="ccx-voet">
        <p className="ccx-totaal" aria-live="polite">
          {cijfer === null ? 'Nog geen score' : <>Cijfer <strong>{cijfer.toLocaleString('nl-NL')}</strong> · {aantal} van {PUNTEN.length} punten</>}
        </p>
        <div className="ptd-acties ptd-acties--rij">
          <button type="submit" className="ptd-knop ptd-knop--primair" disabled={bezig}>{bezig ? 'Opslaan…' : 'Opslaan'}</button>
          {bestaand ? <button type="button" className="ptd-knop ptd-knop--gevaar ptd-rechts" disabled={bezig} onClick={() => void verwijder()}>Verwijderen</button> : null}
        </div>
      </div>
      {fout ? <Foutmelding bericht={fout} /> : null}
    </form>
  )
}
