'use client'

import { useState, useSyncExternalStore, type FormEvent } from 'react'
import { useRouter } from 'next/navigation'
import { Foutmelding } from '@/components/lifeos/os/Foutmelding'
import { WACHTWOORD_MIN, type PinStatus } from '@/lib/lifeos/leads/leads'
import { tokenUitHash } from '@/lib/lifeos/leads/maillink-regels'
import { ptApi } from './api'

// Inloggen op de PT-app (besluit Kane 26-12-2026: wachtwoorden, kiezen en
// vergeten alleen via een maillink, geen goedkeuring door Kane meer).
//  - nog geen wachtwoord en geen e-mailadres: zelf e-mailadres en wachtwoord maken (Kane krijgt een melding);
//  - nog geen wachtwoord maar wel een adres (Kane vulde het in): een link aanvragen;
//  - wel een wachtwoord: inloggen, of Wachtwoord vergeten (zelfde maillink);
//  - de link uit de mail opent deze pagina met #nieuw=<token>: nieuw wachtwoord kiezen;
//  - nog een oude pincode: na het inloggen meteen een wachtwoord kiezen.

type Stap = 'eerste' | 'aanvragen' | 'inloggen' | 'overstappen' | 'verstuurd' | 'nieuw'

const leesStaat = (r: unknown): string | null =>
  typeof r === 'object' && r !== null && typeof (r as { staat?: unknown }).staat === 'string' ? (r as { staat: string }).staat : null

const luisterHash = (f: () => void) => {
  window.addEventListener('hashchange', f)
  return () => window.removeEventListener('hashchange', f)
}

const NIEUW_UITLEG = `Minstens ${WACHTWOORD_MIN} tekens met een letter en een cijfer.`

export function PinPoort({ code, pinStatus, heeftEmail }: { code: string; pinStatus: PinStatus; heeftEmail: boolean }) {
  const token = useSyncExternalStore(luisterHash, () => tokenUitHash(window.location.hash), () => null)
  const [gekozen, setGekozen] = useState<Stap | null>(null)
  const stap: Stap = gekozen ?? (token ? 'nieuw' : pinStatus === 'actief' ? 'inloggen' : heeftEmail ? 'aanvragen' : 'eerste')
  const [bezig, setBezig] = useState(false)
  const [fout, setFout] = useState<string | null>(null)

  async function vraagLink() {
    if (bezig) return
    setBezig(true)
    setFout(null)
    const uit = await ptApi(code, 'maillink', 'POST', {}, leesStaat)
    setBezig(false)
    if (!uit.ok) return setFout(uit.fout)
    setGekozen('verstuurd')
  }

  if (stap === 'verstuurd') {
    return (
      <div role="status" className="ptd-form ptd-smal">
        <h3>Kijk in je mail</h3>
        <p className="ptd-tekst">
          Staat er een e-mailadres bij je account, dan krijg je binnen een paar minuten een mail met een link. Die werkt een uur. Kijk ook bij
          ongewenste mail.
        </p>
        <p className="ptd-hint">Geen mail gekregen? Vraag Kane om je e-mailadres te controleren.</p>
      </div>
    )
  }
  if (stap === 'aanvragen') {
    return (
      <div className="ptd-form ptd-smal">
        <h3>Kies je wachtwoord</h3>
        <p className="ptd-tekst">Je krijgt een mail met een link. Daarmee kies je je wachtwoord en ben je meteen ingelogd.</p>
        <div>
          <button type="button" className="ptd-knop ptd-knop--primair" disabled={bezig} onClick={() => void vraagLink()}>
            {bezig ? 'Bezig…' : 'Stuur me de link'}
          </button>
        </div>
        {fout ? <Foutmelding bericht={fout} /> : null}
      </div>
    )
  }
  if (stap === 'eerste') return <EersteKeer code={code} />
  if (stap === 'nieuw' && token) return <NieuwWachtwoord code={code} token={token} onOpnieuw={() => setGekozen('aanvragen')} />
  return <Inloggen code={code} overstappen={stap === 'overstappen'} onOverstappen={() => setGekozen('overstappen')} onVergeten={() => void vraagLink()} bezigLink={bezig} foutLink={fout} />
}

function Inloggen({ code, overstappen, onOverstappen, onVergeten, bezigLink, foutLink }: {
  code: string; overstappen: boolean; onOverstappen: () => void; onVergeten: () => void; bezigLink: boolean; foutLink: string | null
}) {
  const router = useRouter()
  const [wachtwoord, setWachtwoord] = useState('')
  const [herhaal, setHerhaal] = useState('')
  const [oud, setOud] = useState('')
  const [bezig, setBezig] = useState(false)
  const [fout, setFout] = useState<string | null>(null)

  async function verstuur(e: FormEvent) {
    e.preventDefault()
    if (bezig) return
    if (overstappen && wachtwoord !== herhaal) return setFout('De twee wachtwoorden zijn niet gelijk.')
    setBezig(true)
    setFout(null)
    const uit = overstappen
      ? await ptApi(code, 'wachtwoord', 'POST', { oud, nieuw: wachtwoord }, leesStaat)
      : await ptApi(code, 'inloggen', 'POST', { wachtwoord }, leesStaat)
    setBezig(false)
    if (!uit.ok) return setFout(uit.fout)
    if (uit.waarde === 'kies_wachtwoord') {
      setOud(wachtwoord)
      onOverstappen()
    } else {
      setOud('')
      router.refresh()
    }
    setWachtwoord('')
    setHerhaal('')
  }

  return (
    <form onSubmit={(e) => void verstuur(e)} className="ptd-form ptd-smal" aria-labelledby="inlog-kop">
      <h3 id="inlog-kop">{overstappen ? 'Kies nu een wachtwoord' : 'Inloggen'}</h3>
      <p className="ptd-tekst">
        {overstappen
          ? `De app werkt voortaan met een wachtwoord in plaats van een pincode. ${NIEUW_UITLEG}`
          : 'Een keer per telefoon. Daarna blijf je ingelogd: hooguit 90 dagen, en na 30 dagen niet gebruikt log je opnieuw in.'}
      </p>
      <WachtwoordVeld id="wachtwoord" label={overstappen ? 'Nieuw wachtwoord' : 'Wachtwoord'} waarde={wachtwoord} onWijzig={setWachtwoord} nieuw={overstappen} />
      {overstappen ? <WachtwoordVeld id="wachtwoord-herhaal" label="Herhaal wachtwoord" waarde={herhaal} onWijzig={setHerhaal} nieuw /> : null}
      <div>
        <button type="submit" className="ptd-knop ptd-knop--primair" disabled={bezig}>
          {bezig ? 'Bezig…' : overstappen ? 'Opslaan en inloggen' : 'Inloggen'}
        </button>
      </div>
      {fout ? <Foutmelding bericht={fout} /> : null}
      {overstappen ? null : (
        <p className="ptd-hint">
          <button type="button" className="ptd-tekstknop" disabled={bezigLink} onClick={onVergeten}>
            {bezigLink ? 'Bezig…' : 'Wachtwoord vergeten?'}
          </button>{' '}
          Je krijgt een link in je mail.
        </p>
      )}
      {foutLink ? <Foutmelding bericht={foutLink} /> : null}
    </form>
  )
}

function EersteKeer({ code }: { code: string }) {
  const router = useRouter()
  const [email, setEmail] = useState('')
  const [wachtwoord, setWachtwoord] = useState('')
  const [herhaal, setHerhaal] = useState('')
  const [bezig, setBezig] = useState(false)
  const [fout, setFout] = useState<string | null>(null)

  async function verstuur(e: FormEvent) {
    e.preventDefault()
    if (bezig) return
    if (wachtwoord !== herhaal) return setFout('De twee wachtwoorden zijn niet gelijk.')
    setBezig(true)
    setFout(null)
    const uit = await ptApi(code, 'eerste-keer', 'POST', { email, wachtwoord }, leesStaat)
    setBezig(false)
    if (!uit.ok) return setFout(uit.fout)
    router.refresh()
  }

  return (
    <form onSubmit={(e) => void verstuur(e)} className="ptd-form ptd-smal" aria-labelledby="eerste-kop">
      <h3 id="eerste-kop">Maak je account</h3>
      <p className="ptd-tekst">Een keer: je e-mailadres en een wachtwoord. {NIEUW_UITLEG} Vergeet je het later, dan krijg je een link op dit adres.</p>
      <div className="ptd-veld">
        <label htmlFor="eerste-email">E-mailadres</label>
        <input id="eerste-email" className="ptd-invoer" type="email" inputMode="email" autoComplete="email" maxLength={254} required value={email} onChange={(e) => setEmail(e.target.value)} />
      </div>
      <WachtwoordVeld id="wachtwoord" label="Wachtwoord" waarde={wachtwoord} onWijzig={setWachtwoord} nieuw />
      <WachtwoordVeld id="wachtwoord-herhaal" label="Herhaal wachtwoord" waarde={herhaal} onWijzig={setHerhaal} nieuw />
      <div>
        <button type="submit" className="ptd-knop ptd-knop--primair" disabled={bezig}>{bezig ? 'Bezig…' : 'Account maken'}</button>
      </div>
      {fout ? <Foutmelding bericht={fout} /> : null}
    </form>
  )
}

function NieuwWachtwoord({ code, token, onOpnieuw }: { code: string; token: string; onOpnieuw: () => void }) {
  const router = useRouter()
  const [wachtwoord, setWachtwoord] = useState('')
  const [herhaal, setHerhaal] = useState('')
  const [bezig, setBezig] = useState(false)
  const [fout, setFout] = useState<string | null>(null)
  const [verlopen, setVerlopen] = useState(false)

  async function verstuur(e: FormEvent) {
    e.preventDefault()
    if (bezig) return
    if (wachtwoord !== herhaal) return setFout('De twee wachtwoorden zijn niet gelijk.')
    setBezig(true)
    setFout(null)
    const uit = await ptApi(code, 'nieuw-wachtwoord', 'POST', { token, wachtwoord }, leesStaat)
    setBezig(false)
    if (!uit.ok) {
      setVerlopen(uit.status === 410)
      return setFout(uit.fout)
    }
    // Het token uit de adresbalk, zodat het niet in de geschiedenis blijft staan.
    window.history.replaceState(null, '', window.location.pathname)
    router.refresh()
  }

  return (
    <form onSubmit={(e) => void verstuur(e)} className="ptd-form ptd-smal" aria-labelledby="nieuw-kop">
      <h3 id="nieuw-kop">Kies je wachtwoord</h3>
      <p className="ptd-tekst">{NIEUW_UITLEG} Daarna ben je meteen ingelogd; andere toestellen worden uitgelogd.</p>
      <WachtwoordVeld id="wachtwoord" label="Nieuw wachtwoord" waarde={wachtwoord} onWijzig={setWachtwoord} nieuw />
      <WachtwoordVeld id="wachtwoord-herhaal" label="Herhaal wachtwoord" waarde={herhaal} onWijzig={setHerhaal} nieuw />
      <div>
        <button type="submit" className="ptd-knop ptd-knop--primair" disabled={bezig}>{bezig ? 'Bezig…' : 'Opslaan en inloggen'}</button>
      </div>
      {fout ? <Foutmelding bericht={fout} /> : null}
      {verlopen ? (
        <div><button type="button" className="ptd-knop" onClick={() => { window.history.replaceState(null, '', window.location.pathname); onOpnieuw() }}>Nieuwe link aanvragen</button></div>
      ) : null}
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
