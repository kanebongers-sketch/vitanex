'use client'

import { useRef, useState } from 'react'
import { useRouter } from 'next/navigation'

// Facturen uploaden (PDF, JPG, PNG, Excel), een of meer tegelijk. Elk bestand
// gaat apart naar de server; per bestand zie je wat er gebeurde.

interface Uitkomst {
  naam: string
  ok: boolean
  tekst: string
}

export function FactuurUpload({ code, aiAan }: { code: string; aiAan: boolean }) {
  const router = useRouter()
  const invoer = useRef<HTMLInputElement>(null)
  const [bezig, setBezig] = useState<string | null>(null)
  const [uitkomsten, setUitkomsten] = useState<Uitkomst[]>([])

  async function upload(bestanden: FileList | null) {
    if (!bestanden || bestanden.length === 0) return
    const lijst: Uitkomst[] = []
    for (const b of Array.from(bestanden)) {
      setBezig(aiAan ? `${b.name} wordt geüpload en uitgelezen…` : `${b.name} wordt geüpload…`)
      const form = new FormData()
      form.set('bestand', b)
      const res = await fetch(`/api/pt/${encodeURIComponent(code)}/financials/facturen`, { method: 'POST', body: form }).catch(() => null)
      const j = (res ? await res.json().catch(() => null) : null) as { fout?: string; aiMelding?: string | null; dubbel?: string | null } | null
      if (!res?.ok) lijst.push({ naam: b.name, ok: false, tekst: j?.fout ?? 'Uploaden is niet gelukt.' })
      else lijst.push({ naam: b.name, ok: true, tekst: [j?.dubbel, j?.aiMelding ?? (aiAan ? 'Voorstel klaar: controleer de gegevens.' : 'Geüpload: vul de gegevens in.')].filter(Boolean).join(' ') })
    }
    setBezig(null)
    setUitkomsten(lijst)
    if (invoer.current) invoer.current.value = ''
    router.refresh()
  }

  return (
    <div className="finx-beheer">
      <label
        className="finx-drop"
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => {
          e.preventDefault()
          void upload(e.dataTransfer.files)
        }}
      >
        <input ref={invoer} type="file" multiple accept=".pdf,.jpg,.jpeg,.png,.xlsx,application/pdf,image/jpeg,image/png" className="finx-verborgen" disabled={!!bezig} onChange={(e) => void upload(e.target.files)} />
        <span className="ptd-naam">Sleep facturen hierheen of klik om te kiezen</span>
        <span className="finx-meta">PDF, JPG, PNG of Excel (.xlsx), tot 10 MB per bestand</span>
      </label>
      {bezig ? <p className="finx-meta" role="status">{bezig}</p> : null}
      {uitkomsten.length > 0 ? (
        <ul className="finx-uitkomsten" aria-live="polite">
          {uitkomsten.map((u, i) => (
            <li key={`${u.naam}-${i}`} className={u.ok ? 'finx-goed' : 'ptd-fout'}><strong>{u.naam}</strong>: {u.tekst}</li>
          ))}
        </ul>
      ) : null}
    </div>
  )
}
