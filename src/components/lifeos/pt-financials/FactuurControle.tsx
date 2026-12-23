'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import type { AiVoorstel, FactuurVelden, Terugkerend } from '@/lib/lifeos/pt-financials/factuur'
import type { KostenSoort } from '@/lib/lifeos/pt-financials/resultaat'

// Controle en goedkeuring van een factuur. Een AI-voorstel staat al ingevuld
// maar telt pas mee na "Goedkeuren". Excl, btw en incl rekenen mee: vul je
// excl en het percentage in, dan volgen btw en incl (en andersom vanaf incl).

export interface ControleFactuur extends FactuurVelden {
  id: string | null
  status: string
  heeftBestand: boolean
  bestandsnaam: string | null
  aiVoorstel: AiVoorstel | null
}

interface Props {
  code: string
  f: ControleFactuur
  categorieen: readonly { id: string; naam: string }[]
  vestigingen: readonly { id: string; naam: string }[]
  posten: readonly { id: string; omschrijving: string }[]
}

const euro = (c: number | null) => (c === null ? '' : (c / 100).toFixed(2).replace('.', ','))
function cent(t: string): number | null {
  const s = t.trim().replace(/\s|€/g, '')
  if (s === '') return null
  const n = Number(s.includes(',') ? s.replace(/\./g, '').replace(',', '.') : s)
  return Number.isFinite(n) ? Math.round(n * 100) : NaN
}

export function FactuurControle({ code, f, categorieen, vestigingen, posten }: Props) {
  const router = useRouter()
  const [v, setV] = useState({
    leverancier: f.leverancier ?? '', factuurnummer: f.factuurnummer ?? '', factuurdatum: f.factuurdatum ?? '', vervaldatum: f.vervaldatum ?? '',
    excl: euro(f.excl), btwPct: f.btwBp === null ? '21' : String(f.btwBp / 100), btw: euro(f.btw), incl: euro(f.incl), omschrijving: f.omschrijving ?? '',
    categorieId: f.categorieId ?? '', soort: f.soort as KostenSoort, vestigingId: f.vestigingId ?? '', btwAftrekbaar: f.btwAftrekbaar, terugkerend: f.terugkerend as Terugkerend,
  })
  const [post, setPost] = useState<string>('nieuw')
  const [bezig, setBezig] = useState(false)
  const [melding, setMelding] = useState<{ goed: boolean; tekst: string } | null>(null)
  const zet = (k: keyof typeof v, w: string | boolean) => setV((x) => ({ ...x, [k]: w }))

  function rekenVanExcl() {
    const e = cent(v.excl)
    const p = Number(v.btwPct.replace(',', '.'))
    if (e === null || Number.isNaN(e) || !Number.isFinite(p)) return
    const b = Math.round((e * p) / 100)
    setV((x) => ({ ...x, btw: euro(b), incl: euro(e + b) }))
  }
  function rekenVanIncl() {
    const i = cent(v.incl)
    const p = Number(v.btwPct.replace(',', '.'))
    if (i === null || Number.isNaN(i) || !Number.isFinite(p)) return
    const e = Math.round((i * 100) / (100 + p))
    setV((x) => ({ ...x, excl: euro(e), btw: euro(i - e) }))
  }

  function velden(): Record<string, unknown> | string {
    const excl = cent(v.excl)
    const btw = cent(v.btw)
    const incl = cent(v.incl)
    if ([excl, btw, incl].some((x) => Number.isNaN(x))) return 'Een bedrag klopt niet.'
    const pct = Number(v.btwPct.replace(',', '.'))
    return {
      leverancier: v.leverancier, factuurnummer: v.factuurnummer, factuurdatum: v.factuurdatum || null, vervaldatum: v.vervaldatum || null,
      excl, btw, incl, btwBp: Number.isFinite(pct) ? Math.round(pct * 100) : null, omschrijving: v.omschrijving, categorieId: v.categorieId || null,
      soort: v.soort, vestigingId: v.vestigingId || null, btwAftrekbaar: v.btwAftrekbaar, terugkerend: v.terugkerend,
    }
  }

  async function verstuur(methode: 'POST' | 'PATCH' | 'DELETE', pad: string, body: unknown): Promise<Record<string, unknown> | null> {
    const res = await fetch(`/api/pt/${encodeURIComponent(code)}/financials/facturen${pad}`, { method: methode, headers: { 'Content-Type': 'application/json' }, body: body === undefined ? undefined : JSON.stringify(body) }).catch(() => null)
    const j = (res && res.status !== 204 ? await res.json().catch(() => null) : {}) as Record<string, unknown> | null
    if (!res?.ok) {
      setMelding({ goed: false, tekst: typeof j?.fout === 'string' ? j.fout : 'Het is niet gelukt. Probeer het opnieuw.' })
      return null
    }
    return j ?? {}
  }

  async function opslaan(goedkeuren: boolean) {
    const b = velden()
    if (typeof b === 'string') return setMelding({ goed: false, tekst: b })
    setBezig(true)
    setMelding(null)
    if (!f.id) {
      const j = await verstuur('POST', '', b)
      setBezig(false)
      if (j) router.push(`/${encodeURIComponent(code)}/financials/facturen?tab=controle`)
      return
    }
    const j = await verstuur('PATCH', `/${f.id}`, b)
    if (!j) return setBezig(false)
    if (goedkeuren) {
      const k = await verstuur('POST', `/${f.id}`, { actie: 'goedkeuren', terugkerend: v.terugkerend === 'eenmalig' ? 'geen' : post })
      setBezig(false)
      if (k) router.refresh()
      return
    }
    setBezig(false)
    setMelding({ goed: !j.dubbel, tekst: typeof j.dubbel === 'string' ? j.dubbel : 'Opgeslagen. Keur hem goed als alles klopt.' })
    router.refresh()
  }

  async function actie(soort: 'terug' | 'weg') {
    if (!f.id) return
    if (soort === 'weg' && !window.confirm('Deze factuur verwijderen? Hij telt dan niet meer mee; de historie blijft bewaard.')) return
    setBezig(true)
    const j = soort === 'weg' ? await verstuur('DELETE', `/${f.id}`, undefined) : await verstuur('POST', `/${f.id}`, { actie: 'terug' })
    setBezig(false)
    if (j) router.refresh()
  }

  const goedgekeurd = f.status === 'goedgekeurd'
  const ai = f.aiVoorstel
  return (
    <div className="finx-beheer">
      {ai ? (
        <p className="finx-ai">
          Ingevuld door automatisch uitlezen: controleer elk veld.
          {!ai.bedragenKloppen ? ' Let op: de bedragen op de factuur tellen niet op, kijk ze na.' : ''}
          {ai.categorieTekst && !ai.categorieId ? ` Voorgestelde categorie "${ai.categorieTekst}" bestaat niet; kies er een.` : ''}
        </p>
      ) : null}
      <fieldset className="finx-kolommen" disabled={goedgekeurd || bezig}>
        <label className="finx-veld"><span>Leverancier</span><input value={v.leverancier} onChange={(e) => zet('leverancier', e.target.value)} maxLength={120} /></label>
        <label className="finx-veld"><span>Factuurnummer</span><input value={v.factuurnummer} onChange={(e) => zet('factuurnummer', e.target.value)} maxLength={80} /></label>
        <label className="finx-veld"><span>Factuurdatum</span><input type="date" value={v.factuurdatum} onChange={(e) => zet('factuurdatum', e.target.value)} /></label>
        <label className="finx-veld"><span>Vervaldatum</span><input type="date" value={v.vervaldatum} onChange={(e) => zet('vervaldatum', e.target.value)} /></label>
        <label className="finx-veld"><span>Bedrag excl. btw (€)</span><input inputMode="decimal" value={v.excl} onChange={(e) => zet('excl', e.target.value)} onBlur={rekenVanExcl} /></label>
        <label className="finx-veld"><span>Btw-percentage</span>
          <select value={['21', '9', '0'].includes(v.btwPct) ? v.btwPct : 'anders'} onChange={(e) => zet('btwPct', e.target.value === 'anders' ? '' : e.target.value)} onBlur={rekenVanExcl}>
            <option value="21">21%</option><option value="9">9%</option><option value="0">0% of vrijgesteld</option><option value="anders">Anders</option>
          </select>
        </label>
        {!['21', '9', '0'].includes(v.btwPct) ? <label className="finx-veld"><span>Ander percentage</span><input inputMode="decimal" value={v.btwPct} onChange={(e) => zet('btwPct', e.target.value)} onBlur={rekenVanExcl} /></label> : null}
        <label className="finx-veld"><span>Btw-bedrag (€)</span><input inputMode="decimal" value={v.btw} onChange={(e) => zet('btw', e.target.value)} /></label>
        <label className="finx-veld"><span>Bedrag incl. btw (€)</span><input inputMode="decimal" value={v.incl} onChange={(e) => zet('incl', e.target.value)} onBlur={() => !v.excl && rekenVanIncl()} /></label>
        <label className="finx-veld"><span>Kostencategorie</span>
          <select value={v.categorieId} onChange={(e) => zet('categorieId', e.target.value)}>
            <option value="">Kies…</option>
            {categorieen.map((c) => <option key={c.id} value={c.id}>{c.naam}</option>)}
          </select>
        </label>
        <label className="finx-veld"><span>Soort kosten</span>
          <select value={v.soort} onChange={(e) => zet('soort', e.target.value)}>
            <option value="algemeen">Algemene kosten</option><option value="vestiging">Vestigingsgebonden</option><option value="personeel">Personeelskosten</option>
          </select>
        </label>
        {v.soort === 'vestiging' ? (
          <label className="finx-veld"><span>Vestiging</span>
            <select value={v.vestigingId} onChange={(e) => zet('vestigingId', e.target.value)}>
              <option value="">Kies…</option>
              {vestigingen.map((x) => <option key={x.id} value={x.id}>{x.naam}</option>)}
            </select>
          </label>
        ) : null}
        <label className="finx-veld"><span>Komt terug</span>
          <select value={v.terugkerend} onChange={(e) => zet('terugkerend', e.target.value)}>
            <option value="eenmalig">Eenmalig</option><option value="maandelijks">Elke maand</option><option value="jaarlijks">Elk jaar</option>
          </select>
        </label>
        {v.terugkerend !== 'eenmalig' && f.id && !goedgekeurd ? (
          <label className="finx-veld"><span>Bij goedkeuren</span>
            <select value={post} onChange={(e) => setPost(e.target.value)}>
              <option value="nieuw">Nieuwe terugkerende post maken</option>
              {posten.map((p) => <option key={p.id} value={p.id}>Hoort bij: {p.omschrijving}</option>)}
            </select>
          </label>
        ) : null}
        <label className="finx-veld finx-breed"><span>Omschrijving</span><input value={v.omschrijving} onChange={(e) => zet('omschrijving', e.target.value)} maxLength={500} /></label>
        <label className="finx-veld finx-vink"><input type="checkbox" checked={v.btwAftrekbaar} onChange={(e) => zet('btwAftrekbaar', e.target.checked)} /> <span>Btw is aftrekbaar (voorbelasting)</span></label>
      </fieldset>
      <div className="ptd-acties">
        {goedgekeurd ? (
          <button type="button" className="ptd-knop" disabled={bezig} onClick={() => void actie('terug')}>Terug naar controle</button>
        ) : (
          <>
            {f.id ? <button type="button" className="ptd-knop ptd-knop--primair" disabled={bezig} onClick={() => void opslaan(true)}>Goedkeuren</button> : null}
            <button type="button" className={f.id ? 'ptd-knop' : 'ptd-knop ptd-knop--primair'} disabled={bezig} onClick={() => void opslaan(false)}>{f.id ? 'Opslaan' : 'Factuur toevoegen'}</button>
          </>
        )}
        {f.id && f.heeftBestand ? <a className="ptd-knop" href={`/api/pt/${encodeURIComponent(code)}/financials/facturen/${f.id}/bestand`} target="_blank" rel="noreferrer noopener">Bestand bekijken</a> : null}
        {f.id ? <button type="button" className="ptd-knop" disabled={bezig} onClick={() => void actie('weg')}>Verwijderen</button> : null}
      </div>
      {melding ? <p className={melding.goed ? 'finx-goed' : 'ptd-fout'} role={melding.goed ? 'status' : 'alert'}>{melding.tekst}</p> : null}
    </div>
  )
}
