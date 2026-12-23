'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { euro, leesBedrag } from '@/lib/lifeos/pt-financials/geld'
import { finPost } from './api-post'

// Terugkerende kosten (huur, software, verzekering): een keer invoeren, telt
// elke maand of elk jaar mee. Komt er een factuur voor en koppel je die bij
// het goedkeuren, dan telt in die maand de factuur en niet de post.

export interface TerugkerendWeergave {
  id: string
  omschrijving: string
  leverancier: string | null
  excl: number
  btw: number
  btwAftrekbaar: boolean
  categorieId: string | null
  soort: 'algemeen' | 'vestiging' | 'personeel'
  vestigingId: string | null
  frequentie: 'maand' | 'jaar'
  start: string
  eind: string | null
  actief: boolean
}

interface Props {
  code: string
  posten: readonly TerugkerendWeergave[]
  categorieen: readonly { id: string; naam: string }[]
  vestigingen: readonly { id: string; naam: string }[]
  vandaag: string
}

interface Form {
  id: string | null
  omschrijving: string
  leverancier: string
  excl: string
  btwPct: string
  btwAftrekbaar: boolean
  categorieId: string
  soort: TerugkerendWeergave['soort']
  vestigingId: string
  frequentie: 'maand' | 'jaar'
  start: string
  eind: string
}

const naarTekst = (c: number) => (c / 100).toFixed(2).replace('.', ',')

function leeg(vandaag: string): Form {
  return { id: null, omschrijving: '', leverancier: '', excl: '', btwPct: '21', btwAftrekbaar: true, categorieId: '', soort: 'algemeen', vestigingId: '', frequentie: 'maand', start: `${vandaag.slice(0, 7)}-01`, eind: '' }
}

function vanPost(p: TerugkerendWeergave): Form {
  const pct = p.excl > 0 ? String(Math.round((p.btw * 1000) / p.excl) / 10) : '0'
  return { id: p.id, omschrijving: p.omschrijving, leverancier: p.leverancier ?? '', excl: naarTekst(p.excl), btwPct: pct, btwAftrekbaar: p.btwAftrekbaar, categorieId: p.categorieId ?? '', soort: p.soort, vestigingId: p.vestigingId ?? '', frequentie: p.frequentie, start: p.start, eind: p.eind ?? '' }
}

export function TerugkerendBeheer({ code, posten, categorieen, vestigingen, vandaag }: Props) {
  const router = useRouter()
  const [form, setForm] = useState<Form | null>(null)
  const [fout, setFout] = useState<string | null>(null)
  const [bezig, setBezig] = useState(false)
  const naam = (lijst: readonly { id: string; naam: string }[], id: string | null) => lijst.find((x) => x.id === id)?.naam ?? '–'
  const zet = <K extends keyof Form>(k: K, w: Form[K]) => setForm((f) => (f ? { ...f, [k]: w } : f))

  async function bewaar(f: Form, extra: Partial<{ actief: boolean; eind: string }> = {}) {
    const excl = leesBedrag(f.excl)
    const pct = Number(f.btwPct.replace(',', '.'))
    if (excl === null || !Number.isFinite(pct) || pct < 0 || pct > 100) {
      setFout('Vul een geldig bedrag en btw-percentage in.')
      return
    }
    setBezig(true)
    const body = {
      id: f.id, omschrijving: f.omschrijving, leverancier: f.leverancier, excl, btw: Math.round((excl * pct) / 100), btwAftrekbaar: f.btwAftrekbaar,
      categorieId: f.categorieId || null, soort: f.soort, vestigingId: f.soort === 'vestiging' ? f.vestigingId || null : null,
      frequentie: f.frequentie, start: f.start, eind: (extra.eind ?? f.eind) || null, actief: extra.actief ?? true,
    }
    const e = await finPost(`/api/pt/${encodeURIComponent(code)}/financials/terugkerend`, body)
    setBezig(false)
    setFout(e)
    if (!e) {
      setForm(null)
      router.refresh()
    }
  }

  function stop(p: TerugkerendWeergave) {
    const [j, m] = vandaag.split('-').map(Number)
    const laatste = new Date(Date.UTC(j, m, 0)).toISOString().slice(0, 10)
    if (!window.confirm(`"${p.omschrijving}" stoppen na deze maand (einddatum ${laatste})? Eerdere maanden blijven kloppen.`)) return
    void bewaar(vanPost(p), { eind: laatste })
  }

  return (
    <>
      {fout ? <p className="ptd-fout" role="alert">{fout}</p> : null}
      <div className="ptd-scroll">
        <table className="ptd-tabel finx-tabel">
          <caption className="sr-only">Terugkerende kosten</caption>
          <thead>
            <tr><th scope="col">Omschrijving</th><th scope="col" data-getal="">Excl. btw</th><th scope="col">Per</th><th scope="col">Categorie</th><th scope="col">Waar</th><th scope="col">Loopt</th><th scope="col"><span className="sr-only">Acties</span></th></tr>
          </thead>
          <tbody>
            {posten.length === 0 ? <tr><td colSpan={7} className="ptd-leeg">Nog geen terugkerende kosten. Voeg huur, software of verzekeringen toe, of maak er een vanuit een factuur.</td></tr> : null}
            {posten.map((p) => {
              const gestopt = !p.actief || (p.eind !== null && p.eind < vandaag)
              return (
                <tr key={p.id} data-onder={gestopt || undefined}>
                  <th scope="row">{p.omschrijving}{p.leverancier ? <span className="finx-meta"> · {p.leverancier}</span> : null}</th>
                  <td data-getal="">{euro(p.excl)}</td>
                  <td>{p.frequentie === 'maand' ? 'maand' : 'jaar'}</td>
                  <td>{naam(categorieen, p.categorieId)}</td>
                  <td>{p.soort === 'vestiging' ? naam(vestigingen, p.vestigingId) : p.soort === 'personeel' ? 'Personeel' : 'Algemeen'}</td>
                  <td>{new Date(p.start).toLocaleDateString('nl-NL')}{p.eind ? ` t/m ${new Date(p.eind).toLocaleDateString('nl-NL')}` : ', doorlopend'}{gestopt ? <span className="ptd-badge">gestopt</span> : null}</td>
                  <td>
                    <div className="ptd-acties">
                      <button type="button" className="ptd-knop" disabled={bezig} onClick={() => { setFout(null); setForm(vanPost(p)) }}>Aanpassen</button>
                      {!gestopt && !p.eind ? <button type="button" className="ptd-knop" disabled={bezig} onClick={() => stop(p)}>Stoppen</button> : null}
                    </div>
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>

      {form ? (
        <div className="finx-beheer" role="group" aria-label={form.id ? 'Terugkerende kosten aanpassen' : 'Terugkerende kosten toevoegen'}>
          <fieldset className="finx-kolommen" disabled={bezig}>
            <label className="finx-veld finx-breed"><span>Omschrijving</span><input value={form.omschrijving} maxLength={200} onChange={(e) => zet('omschrijving', e.target.value)} /></label>
            <label className="finx-veld"><span>Leverancier</span><input value={form.leverancier} maxLength={120} onChange={(e) => zet('leverancier', e.target.value)} /></label>
            <label className="finx-veld"><span>Bedrag excl. btw (€)</span><input inputMode="decimal" value={form.excl} onChange={(e) => zet('excl', e.target.value)} /></label>
            <label className="finx-veld"><span>Btw-percentage</span><input inputMode="decimal" value={form.btwPct} onChange={(e) => zet('btwPct', e.target.value)} /></label>
            <label className="finx-vink"><input type="checkbox" checked={form.btwAftrekbaar} onChange={(e) => zet('btwAftrekbaar', e.target.checked)} /> Btw is aftrekbaar</label>
            <label className="finx-veld"><span>Per</span>
              <select value={form.frequentie} onChange={(e) => zet('frequentie', e.target.value as Form['frequentie'])}><option value="maand">Maand</option><option value="jaar">Jaar (in de maand van de start)</option></select>
            </label>
            <label className="finx-veld"><span>Categorie</span>
              <select value={form.categorieId} onChange={(e) => zet('categorieId', e.target.value)}><option value="">Kies…</option>{categorieen.map((c) => <option key={c.id} value={c.id}>{c.naam}</option>)}</select>
            </label>
            <label className="finx-veld"><span>Soort</span>
              <select value={form.soort} onChange={(e) => zet('soort', e.target.value as Form['soort'])}><option value="algemeen">Algemeen</option><option value="vestiging">Vestiging</option><option value="personeel">Personeel</option></select>
            </label>
            {form.soort === 'vestiging' ? (
              <label className="finx-veld"><span>Vestiging</span>
                <select value={form.vestigingId} onChange={(e) => zet('vestigingId', e.target.value)}><option value="">Kies…</option>{vestigingen.map((v) => <option key={v.id} value={v.id}>{v.naam}</option>)}</select>
              </label>
            ) : null}
            <label className="finx-veld"><span>Start</span><input type="date" value={form.start} onChange={(e) => zet('start', e.target.value)} /></label>
            <label className="finx-veld"><span>Einde (leeg = doorlopend)</span><input type="date" value={form.eind} onChange={(e) => zet('eind', e.target.value)} /></label>
          </fieldset>
          <p className="ptd-hint">Telde de post al mee in een afgesloten maand, dan kun je alleen nog een einddatum zetten. Maak daarna zo nodig een nieuwe post.</p>
          <div className="ptd-acties">
            <button type="button" className="ptd-knop ptd-knop--primair" disabled={bezig} onClick={() => void bewaar(form)}>{form.id ? 'Opslaan' : 'Toevoegen'}</button>
            <button type="button" className="ptd-knop" disabled={bezig} onClick={() => setForm(null)}>Annuleren</button>
          </div>
        </div>
      ) : (
        <div className="ptd-acties"><button type="button" className="ptd-knop ptd-knop--primair" onClick={() => { setFout(null); setForm(leeg(vandaag)) }}>Terugkerende kosten toevoegen</button></div>
      )}
    </>
  )
}
