'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import type { Blok, Weekdag } from '@/lib/lifeos/pt-financials/werktijden'
import type { TeltIn } from '@/lib/lifeos/pt-financials/resultaat'

// Instellingen van PT Financials: werktijden, waarschuwingen en kostencategorieën.

const DAGEN = ['Maandag', 'Dinsdag', 'Woensdag', 'Donderdag', 'Vrijdag', 'Zaterdag', 'Zondag']

async function post(url: string, body: unknown, methode: 'POST' | 'DELETE' = 'POST'): Promise<string | null> {
  const res = await fetch(url, { method: methode, headers: { 'Content-Type': 'application/json' }, body: methode === 'POST' ? JSON.stringify(body) : undefined }).catch(() => null)
  if (res?.ok) return null
  const j: unknown = res ? await res.json().catch(() => null) : null
  const f = typeof j === 'object' && j !== null ? (j as { fout?: unknown }).fout : null
  return typeof f === 'string' ? f : 'Opslaan is niet gelukt.'
}

interface WerktijdProps {
  code: string
  scope: 'standaard' | 'vestiging' | 'medewerker'
  sleutel: string
  titel: string
  blokken: readonly Blok[] | null
  standaard: readonly Blok[]
}

export function WerktijdenEditor({ code, scope, sleutel, titel, blokken, standaard }: WerktijdProps) {
  const router = useRouter()
  const begin = blokken ?? standaard
  const [dagen, setDagen] = useState(() => DAGEN.map((_, i) => {
    const b = begin.find((x) => x.weekdag === i)
    return { aan: !!b, van: b?.van ?? '08:00', tot: b?.tot ?? '17:00' }
  }))
  const [fout, setFout] = useState<string | null>(null)
  const [bezig, setBezig] = useState(false)

  async function opslaan(weg = false) {
    setBezig(true)
    const blok: Blok[] = dagen.flatMap((d, i) => (d.aan ? [{ weekdag: i as Weekdag, van: d.van, tot: d.tot }] : []))
    const f = await post(`/api/pt/${encodeURIComponent(code)}/financials/werktijden`, { scope, sleutel, blokken: weg ? null : blok })
    setBezig(false)
    setFout(f)
    if (!f) router.refresh()
  }

  return (
    <div className="finx-beheer">
      <p className="finx-meta">{titel}{scope !== 'standaard' && !blokken ? ' · volgt nu de standaard' : ''}</p>
      <div className="finx-werktijden">
        {dagen.map((d, i) => (
          <div key={DAGEN[i]} className="finx-werkdag">
            <label className="finx-vink"><input type="checkbox" checked={d.aan} onChange={(e) => setDagen((x) => x.map((y, n) => (n === i ? { ...y, aan: e.target.checked } : y)))} /> {DAGEN[i]}</label>
            <input type="time" aria-label={`${DAGEN[i]} van`} value={d.van} disabled={!d.aan} onChange={(e) => setDagen((x) => x.map((y, n) => (n === i ? { ...y, van: e.target.value } : y)))} />
            <input type="time" aria-label={`${DAGEN[i]} tot`} value={d.tot} disabled={!d.aan} onChange={(e) => setDagen((x) => x.map((y, n) => (n === i ? { ...y, tot: e.target.value } : y)))} />
          </div>
        ))}
      </div>
      <div className="ptd-acties">
        <button type="button" className="ptd-knop ptd-knop--primair" disabled={bezig} onClick={() => void opslaan()}>Werktijden opslaan</button>
        {scope !== 'standaard' && blokken ? <button type="button" className="ptd-knop" disabled={bezig} onClick={() => void opslaan(true)}>Terug naar standaard</button> : null}
      </div>
      {fout ? <p className="ptd-fout" role="alert">{fout}</p> : null}
    </div>
  )
}

export function WaarschuwingEditor({ code, regels }: { code: string; regels: { margeMinBp: number; personeelMaxBp: number; omzetDalingBp: number; kostenStijgingBp: number } }) {
  const router = useRouter()
  const [w, setW] = useState(() => Object.fromEntries(Object.entries(regels).map(([k, v]) => [k, String(v / 100)])) as Record<keyof typeof regels, string>)
  const [fout, setFout] = useState<string | null>(null)
  const velden: { k: keyof typeof regels; label: string }[] = [
    { k: 'margeMinBp', label: 'Waarschuw bij een winstmarge onder (%)' },
    { k: 'personeelMaxBp', label: 'Waarschuw als personeelskosten meer zijn dan (% van de omzet)' },
    { k: 'omzetDalingBp', label: 'Waarschuw bij een omzetdaling van meer dan (%)' },
    { k: 'kostenStijgingBp', label: 'Waarschuw bij een stijging van overige kosten van meer dan (%)' },
  ]
  async function opslaan() {
    const body = Object.fromEntries(velden.map((v) => [v.k, Math.round(Number(w[v.k].replace(',', '.')) * 100)]))
    const f = await post(`/api/pt/${encodeURIComponent(code)}/financials/instellingen`, body)
    setFout(f)
    if (!f) router.refresh()
  }
  return (
    <div className="finx-beheer">
      <div className="finx-kolommen">
        {velden.map((v) => (
          <label key={v.k} className="finx-veld"><span>{v.label}</span><input inputMode="decimal" value={w[v.k]} onChange={(e) => setW((x) => ({ ...x, [v.k]: e.target.value }))} /></label>
        ))}
      </div>
      <div className="ptd-acties"><button type="button" className="ptd-knop ptd-knop--primair" onClick={() => void opslaan()}>Waarschuwingen opslaan</button></div>
      <p className="ptd-hint">Een vestiging die verlies draait krijgt altijd een waarschuwing.</p>
      {fout ? <p className="ptd-fout" role="alert">{fout}</p> : null}
    </div>
  )
}

const TELT_LABEL: Record<TeltIn, string> = { operationeel: 'Operationeel resultaat', netto: 'Alleen nettowinst', uitsluiten: 'Niet meetellen' }

export function CategorieEditor({ code, categorieen }: { code: string; categorieen: readonly { id: string; naam: string; teltIn: TeltIn; actief: boolean; standaard: boolean }[] }) {
  const router = useRouter()
  const [nieuw, setNieuw] = useState('')
  const [fout, setFout] = useState<string | null>(null)
  const basis = `/api/pt/${encodeURIComponent(code)}/financials/categorieen`
  async function zet(c: { id: string | null; naam: string; teltIn: TeltIn; actief: boolean }) {
    const f = await post(basis, c)
    setFout(f)
    if (!f) router.refresh()
  }
  async function weg(id: string, naam: string) {
    if (!window.confirm(`Categorie ${naam} verwijderen?`)) return
    const f = await post(`${basis}?id=${id}`, null, 'DELETE')
    setFout(f)
    if (!f) router.refresh()
  }
  return (
    <div className="finx-beheer">
      <div className="ptd-scroll">
        <table className="ptd-tabel finx-tabel">
          <thead><tr><th>Categorie</th><th>Telt mee in</th><th>Actief</th><th></th></tr></thead>
          <tbody>
            {categorieen.map((c) => (
              <tr key={c.id}>
                <th scope="row">{c.naam}</th>
                <td>
                  <select aria-label={`Waar telt ${c.naam} mee`} value={c.teltIn} onChange={(e) => void zet({ id: c.id, naam: c.naam, teltIn: e.target.value as TeltIn, actief: c.actief })}>
                    {(Object.keys(TELT_LABEL) as TeltIn[]).map((t) => <option key={t} value={t}>{TELT_LABEL[t]}</option>)}
                  </select>
                </td>
                <td><input type="checkbox" aria-label={`${c.naam} actief`} checked={c.actief} onChange={(e) => void zet({ id: c.id, naam: c.naam, teltIn: c.teltIn, actief: e.target.checked })} /></td>
                <td><button type="button" className="ptd-knop ptd-knop--klein" onClick={() => void weg(c.id, c.naam)}>Verwijderen</button></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="finx-upload">
        <label className="finx-veld"><span>Nieuwe categorie</span><input value={nieuw} onChange={(e) => setNieuw(e.target.value)} maxLength={60} /></label>
        <button type="button" className="ptd-knop" disabled={nieuw.trim() === ''} onClick={() => { void zet({ id: null, naam: nieuw.trim(), teltIn: 'netto', actief: true }); setNieuw('') }}>Toevoegen</button>
      </div>
      {fout ? <p className="ptd-fout" role="alert">{fout}</p> : null}
    </div>
  )
}
