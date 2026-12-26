'use client'

import { useState, type FormEvent } from 'react'
import { useRouter } from 'next/navigation'
import { Foutmelding } from '@/components/lifeos/os/Foutmelding'
import { WACHTWOORD_MIN, type PinStatus } from '@/lib/lifeos/leads/leads'
import { ptApi } from './api'

// Voor het dashboard: wachtwoord kiezen (eerste keer of na een reset), wachten op
// Kane's goedkeuring, of inloggen op dit toestel. Na het kiezen ziet de PT'er een
// keer een controlecode; Kane vraagt die na voor hij goedkeurt (zo kan niemand
// anders ongemerkt als eerste een wachtwoord zetten op deze openbare link).
// Wie nog met de oude pincode inlogt, kiest meteen daarna een wachtwoord.

type Stap = PinStatus | 'overstappen'

interface Antwoord {
  staat: string | null
  controle: string | null
}

const leesAntwoord = (r: unknown): Antwoord | null => {
  if (typeof r !== 'object' || r === null) return null
  const o = r as { staat?: unknown; controle?: unknown }
  return { staat: typeof o.staat === 'string' ? o.staat : null, controle: typeof o.controle === 'string' ? o.controle : null }
}

const KOP: Record<Exclude<Stap, 'wacht'>, string> = { geen: 'Kies je wachtwoord', actief: 'Inloggen', overstappen: 'Kies nu een wachtwoord' }
const UITLEG: Record<Exclude<Stap, 'wacht'>, string> = {
  geen: `Minstens ${WACHTWOORD_MIN} tekens met een letter en een cijfer. Kane keurt het eerst goed; daarna log je ermee in.`,
  actief: 'Een keer per telefoon. Daarna blijf je ingelogd: hooguit 90 dagen, en na 30 dagen niet gebruikt log je opnieuw in.',
  overstappen: `De app werkt voortaan met een wachtwoord in plaats van een pincode. Minstens ${WACHTWOORD_MIN} tekens met een letter en een cijfer.`,
}

export function PinPoort({ code, pinStatus }: { code: string; pinStatus: PinStatus }) {
  const router = useRouter()
  const [stap, setStap] = useState<Stap>(pinStatus)
  const [wachtwoord, setWachtwoord] = useState('')
  const [herhaal, setHerhaal] = useState('')
  const [oud, setOud] = useState('')
  const [bezig, setBezig] = useState(false)
  const [fout, setFout] = useState<string | null>(null)
  const [controle, setControle] = useState<string | null>(null)
  const nieuw = stap === 'geen' || stap === 'overstappen'

  async function verstuur(e: FormEvent) {
    e.preventDefault()
    if (bezig) return
    if (nieuw && wachtwoord.length < WACHTWOORD_MIN) return setFout(`Kies minstens ${WACHTWOORD_MIN} tekens.`)
    if (nieuw && wachtwoord !== herhaal) return setFout('De twee wachtwoorden zijn niet gelijk.')
    setBezig(true)
    setFout(null)
    const uit = stap === 'geen'
      ? await ptApi(code, 'pin', 'POST', { wachtwoord }, leesAntwoord)
      : stap === 'overstappen'
        ? await ptApi(code, 'wachtwoord', 'POST', { oud, nieuw: wachtwoord }, leesAntwoord)
        : await ptApi(code, 'inloggen', 'POST', { wachtwoord }, leesAntwoord)
    setBezig(false)
    if (!uit.ok) return setFout(uit.fout)
    if (stap === 'geen') {
      setControle(uit.waarde.controle)
      setStap('wacht')
    } else if (uit.waarde.staat === 'kies_wachtwoord') {
      setOud(wachtwoord)
      setStap('overstappen')
    } else {
      setOud('')
      router.refresh()
    }
    setWachtwoord('')
    setHerhaal('')
  }

  if (stap === 'wacht') {
    return (
      <div role="status" className="ptd-form ptd-smal">
        <h3>Je wachtwoord wacht op goedkeuring</h3>
        {controle ? (
          <p className="ptd-tekst">
            Je controlecode: <strong className="ptd-controle">{controle}</strong>. Kane vraagt je om deze code voordat hij je wachtwoord
            goedkeurt. Je ziet hem maar een keer; schrijf hem op of stuur hem nu naar Kane.
          </p>
        ) : null}
        <p className="ptd-tekst">
          Daarna log je hier in met je wachtwoord. Kom straks terug of vernieuw de pagina. Heb je zelf geen wachtwoord gekozen? Laat het Kane weten.
        </p>
        <div><button type="button" className="ptd-knop" onClick={() => router.refresh()}>Vernieuwen</button></div>
      </div>
    )
  }

  return (
    <form onSubmit={(e) => void verstuur(e)} className="ptd-form ptd-smal" aria-labelledby="inlog-kop">
      <h3 id="inlog-kop">{KOP[stap]}</h3>
      <p className="ptd-tekst">{UITLEG[stap]}</p>
      <WachtwoordVeld id="wachtwoord" label={nieuw ? 'Nieuw wachtwoord' : 'Wachtwoord'} waarde={wachtwoord} onWijzig={setWachtwoord} nieuw={nieuw} />
      {nieuw ? <WachtwoordVeld id="wachtwoord-herhaal" label="Herhaal wachtwoord" waarde={herhaal} onWijzig={setHerhaal} nieuw /> : null}
      <div>
        <button type="submit" className="ptd-knop ptd-knop--primair" disabled={bezig}>
          {bezig ? 'Bezig…' : stap === 'geen' ? 'Wachtwoord aanvragen' : stap === 'overstappen' ? 'Opslaan en inloggen' : 'Inloggen'}
        </button>
      </div>
      {fout ? <Foutmelding bericht={fout} /> : null}
      {stap === 'actief' ? <p className="ptd-hint">Wachtwoord vergeten? Vraag Kane: hij reset het in de app, daarna kies je een nieuw.</p> : null}
    </form>
  )
}

export function WachtwoordVeld({ id, label, waarde, onWijzig, nieuw }: { id: string; label: string; waarde: string; onWijzig: (v: string) => void; nieuw: boolean }) {
  const [zien, setZien] = useState(false)
  return (
    <div className="ptd-veld">
      <label htmlFor={id}>{label}</label>
      <div className="ptd-wachtwoord">
        <input
          id={id}
          type={zien ? 'text' : 'password'}
          autoComplete={nieuw ? 'new-password' : 'current-password'}
          minLength={nieuw ? WACHTWOORD_MIN : undefined}
          maxLength={128}
          value={waarde}
          onChange={(e) => onWijzig(e.target.value)}
          required
          className="ptd-invoer"
        />
        <button type="button" className="ptd-knop ptd-knop--klein" onClick={() => setZien((z) => !z)} aria-pressed={zien} aria-controls={id}>
          {zien ? 'Verberg' : 'Toon'}
        </button>
      </div>
    </div>
  )
}
