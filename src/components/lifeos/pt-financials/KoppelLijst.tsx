'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'

// Klanten uit Sportivity aan een PT'er koppelen, of een koppeling corrigeren.
// Een correctie geldt vanaf de gekozen datum; de oude koppeling blijft in de historie.

export interface KoppelKlant {
  sleutel: string
  naam: string
  omzetIncl: number
  eersteDatum: string
  persoonId: string | null
  bron: string | null
}

const EURO = new Intl.NumberFormat('nl-NL', { style: 'currency', currency: 'EUR' })

export function KoppelLijst({ code, klanten, pts }: { code: string; klanten: readonly KoppelKlant[]; pts: readonly { id: string; naam: string }[] }) {
  const router = useRouter()
  const [bezig, setBezig] = useState<string | null>(null)
  const [fout, setFout] = useState<string | null>(null)
  const [vanaf, setVanaf] = useState<Record<string, string>>({})

  async function koppel(k: KoppelKlant, persoonId: string) {
    setBezig(k.sleutel)
    setFout(null)
    const res = await fetch(`/api/pt/${encodeURIComponent(code)}/financials/koppelingen`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ klantSleutel: k.sleutel, persoonId: persoonId || null, vanaf: vanaf[k.sleutel] || k.eersteDatum }),
    }).catch(() => null)
    setBezig(null)
    if (!res?.ok) {
      const j: unknown = res ? await res.json().catch(() => null) : null
      const f = typeof j === 'object' && j !== null ? (j as { fout?: unknown }).fout : null
      return setFout(typeof f === 'string' ? f : 'Koppelen is niet gelukt.')
    }
    router.refresh()
  }

  if (klanten.length === 0) return <p className="ptd-leeg">Nog geen klanten uit Sportivity.</p>
  return (
    <>
      {fout ? <p className="ptd-fout" role="alert">{fout}</p> : null}
      <div className="ptd-scroll">
        <table className="ptd-tabel finx-tabel">
          <thead>
            <tr><th>Klant</th><th>Omzet (incl. btw)</th><th>PT-medewerker</th><th>Geldt vanaf</th></tr>
          </thead>
          <tbody>
            {klanten.map((k) => (
              <tr key={k.sleutel} data-onder={k.persoonId ? undefined : true}>
                <th scope="row">{k.naam}{k.bron === 'pt-app' ? <span className="ptd-badge">uit PT-app</span> : null}</th>
                <td>{EURO.format(k.omzetIncl / 100)}</td>
                <td>
                  <select aria-label={`PT'er van ${k.naam}`} value={k.persoonId ?? ''} disabled={bezig === k.sleutel} onChange={(e) => void koppel(k, e.target.value)}>
                    <option value="">Nog niet gekoppeld</option>
                    {pts.map((p) => <option key={p.id} value={p.id}>{p.naam}</option>)}
                  </select>
                </td>
                <td>
                  <input type="date" aria-label={`Vanaf welke datum voor ${k.naam}`} value={vanaf[k.sleutel] ?? k.eersteDatum} onChange={(e) => setVanaf((v) => ({ ...v, [k.sleutel]: e.target.value }))} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="ptd-hint">Kies eerst vanaf welke datum het geldt en daarna de PT&apos;er. Een wijziging sluit de oude koppeling af op de dag ervoor; eerdere maanden blijven bij de oude PT&apos;er.</p>
    </>
  )
}
