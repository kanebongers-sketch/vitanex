'use client'

import { useState, useSyncExternalStore, type FormEvent } from 'react'
import { useRouter } from 'next/navigation'
import { Foutmelding } from '@/components/lifeos/os/Foutmelding'
import { Check } from 'lucide-react'
import { WACHTWOORD_MIN, wachtwoordEisen, type PinStatus } from '@/lib/lifeos/leads/leads'
import { tokenUitHash } from '@/lib/lifeos/leads/maillink-regels'
import { ptApi } from './api'

// Inloggen op de PT-app (besluit Kane 26-12-2026: wachtwoorden, kiezen en
// vergeten alleen via een maillink, geen goedkeuring door Kane meer).
//  - nog geen wachtwoord en geen e-mailadres: zelf e-mailadres en wachtwoord maken (Kane krijgt een melding);
//  - nog geen wachtwoord maar wel een adres (Kane vulde het in): een link aanvragen;
//  - wel een wachtwoord: inloggen, of Wachtwoord vergeten (zelfde maillink);
//  - de link uit de mail opent deze pagina met #nieuw=<token>: nieuw wachtwoord kiezen;
//  - nog een oude pincode: na het inloggen op een scherm e-mailadres (als dat er
//    nog niet is) en wachtwoord kiezen, en klaar.
// Overal een wachtwoordveld met Toon en vinkjes per eis, geen herhaalveld.

type Stap = 'eerste' | 'aanvragen' | 'inloggen' | 'overstappen' | 'verstuurd' | 'nieuw' | 'vergeten'

const leesStaat = (r: unknown): string | null =>
  typeof r === 'object' && r !== null && typeof (r as { staat?: unknown }).staat === 'string' ? (r as { staat: string }).staat : null

const luisterHash = (f: () => void) => {
  window.addEventListener('hashchange', f)
  return () => window.removeEventListener('hashchange', f)
}


export function PinPoort({ code, pinStatus, heeftEmail, heeftWachtwoord }: { code: string; pinStatus: PinStatus; heeftEmail: boolean; heeftWachtwoord: boolean }) {
  const token = useSyncExternalStore(luisterHash, () => tokenUitHash(window.location.hash), () => null)
  const [gekozen, setGekozen] = useState<Stap | null>(null)
  const stap: Stap = gekozen ?? (token ? 'nieuw' : pinStatus === 'actief' ? 'inloggen' : heeftEmail ? 'aanvragen' : 'eerste')
  const [bezig, setBezig] = useState(false)
  const [fout, setFout] = useState<string | null>(null)
  const [naar, setNaar] = useState<string | null>(null)

  async function vraagLink(email?: string) {
    if (bezig) return
    setBezig(true)
    setFout(null)
    const uit = await ptApi(code, 'maillink', 'POST', email ? { email } : {}, leesStaat)
    setBezig(false)
    if (!uit.ok) return setFout(uit.fout)
    setNaar(email ?? null)
    setGekozen('verstuurd')
  }

  if (stap === 'verstuurd') {
    return (
      <div role="status" className="ptd-form ptd-smal">
        <h3>Kijk in je mail</h3>
        <p className="ptd-tekst">
          {naar
            ? `Je krijgt binnen een paar minuten een mail op ${naar} met een link. Die werkt een uur. Kijk ook bij ongewenste mail.`
            : 'Staat er een e-mailadres bij je account, dan krijg je binnen een paar minuten een mail met een link. Die werkt een uur. Kijk ook bij ongewenste mail.'}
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
  if (stap === 'vergeten') return <VergetenZonderEmail bezig={bezig} fout={fout} onVerstuur={(email) => void vraagLink(email)} onTerug={() => setGekozen('inloggen')} />
  if (stap === 'eerste') return <EersteKeer code={code} />
  if (stap === 'nieuw' && token) return <NieuwWachtwoord code={code} token={token} onOpnieuw={() => setGekozen('aanvragen')} />
  return <Inloggen code={code} heeftEmail={heeftEmail} metPincode={!heeftWachtwoord} overstappen={stap === 'overstappen'} onOverstappen={() => setGekozen('overstappen')} onVergeten={() => (heeftEmail ? void vraagLink() : setGekozen('vergeten'))} bezigLink={bezig} foutLink={fout} />
}

/**
 * Wachtwoord vergeten zonder e-mailadres bij het account (besluit Kane 29-12-2026):
 * vul het hier in, de link gaat naar dat adres en Kane krijgt een melding.
 */
function VergetenZonderEmail({ bezig, fout, onVerstuur, onTerug }: { bezig: boolean; fout: string | null; onVerstuur: (email: string) => void; onTerug: () => void }) {
  const [email, setEmail] = useState('')
  return (
    <form className="ptd-form ptd-smal" aria-labelledby="vergeten-kop" onSubmit={(e) => { e.preventDefault(); onVerstuur(email.trim()) }}>
      <h3 id="vergeten-kop">Wachtwoord vergeten</h3>
      <p className="ptd-tekst">Bij je account staat nog geen e-mailadres. Vul het hier in: je krijgt meteen een mail met een link om een nieuw wachtwoord te kiezen.</p>
      <EmailVeld id="vergeten-email" waarde={email} onWijzig={setEmail} />
      <div className="ptd-acties">
        <button type="submit" className="ptd-knop ptd-knop--primair" disabled={bezig}>{bezig ? 'Bezig…' : 'Stuur me de link'}</button>
        <button type="button" className="ptd-tekstknop" onClick={onTerug} disabled={bezig}>Terug naar inloggen</button>
      </div>
      {fout ? <Foutmelding bericht={fout} /> : null}
    </form>
  )
}

function Inloggen({ code, heeftEmail, metPincode, overstappen, onOverstappen, onVergeten, bezigLink, foutLink }: {
  code: string; heeftEmail: boolean; metPincode: boolean; overstappen: boolean; onOverstappen: () => void; onVergeten: () => void; bezigLink: boolean; foutLink: string | null
}) {
  const router = useRouter()
  const [wachtwoord, setWachtwoord] = useState('')
  const [email, setEmail] = useState('')
  const [oud, setOud] = useState('')
  const [bezig, setBezig] = useState(false)
  const [fout, setFout] = useState<string | null>(null)

  async function verstuur(e: FormEvent) {
    e.preventDefault()
    if (bezig) return
    setBezig(true)
    setFout(null)
    const uit = overstappen
      ? await ptApi(code, 'wachtwoord', 'POST', { oud, nieuw: wachtwoord, ...(heeftEmail ? {} : { email }) }, leesStaat)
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
  }

  return (
    <form onSubmit={(e) => void verstuur(e)} className="ptd-form ptd-smal" aria-labelledby="inlog-kop">
      <h3 id="inlog-kop">{overstappen ? 'Nog een keer: je account' : 'Inloggen'}</h3>
      <p className="ptd-tekst">
        {overstappen
          ? heeftEmail
            ? 'De app werkt voortaan met een wachtwoord in plaats van een pincode. Kies het hier en je bent binnen.'
            : 'De app werkt voortaan met je e-mailadres en een wachtwoord in plaats van een pincode. Vul ze hier in en je bent binnen.'
          : metPincode
            ? 'Log nog een keer in met je pincode. Daarna kies je een wachtwoord en ben je binnen.'
            : 'Een keer per telefoon. Daarna blijf je ingelogd: hooguit 90 dagen, en na 30 dagen niet gebruikt log je opnieuw in.'}
      </p>
      {overstappen && !heeftEmail ? <EmailVeld id="overstap-email" waarde={email} onWijzig={setEmail} /> : null}
      <WachtwoordVeld id="wachtwoord" label={overstappen ? 'Nieuw wachtwoord' : metPincode ? 'Pincode' : 'Wachtwoord'} waarde={wachtwoord} onWijzig={setWachtwoord} nieuw={overstappen} cijfers={!overstappen && metPincode} />
      <div>
        <button type="submit" className="ptd-knop ptd-knop--primair" disabled={bezig}>
          {bezig ? 'Bezig…' : overstappen ? 'Klaar' : 'Inloggen'}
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
  const [bezig, setBezig] = useState(false)
  const [fout, setFout] = useState<string | null>(null)

  async function verstuur(e: FormEvent) {
    e.preventDefault()
    if (bezig) return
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
      <p className="ptd-tekst">Een keer: je e-mailadres en een wachtwoord. Vergeet je het later, dan krijg je een link op dit adres.</p>
      <EmailVeld id="eerste-email" waarde={email} onWijzig={setEmail} />
      <WachtwoordVeld id="wachtwoord" label="Wachtwoord" waarde={wachtwoord} onWijzig={setWachtwoord} nieuw />
      <div>
        <button type="submit" className="ptd-knop ptd-knop--primair" disabled={bezig}>{bezig ? 'Bezig…' : 'Klaar'}</button>
      </div>
      {fout ? <Foutmelding bericht={fout} /> : null}
    </form>
  )
}

function NieuwWachtwoord({ code, token, onOpnieuw }: { code: string; token: string; onOpnieuw: () => void }) {
  const router = useRouter()
  const [wachtwoord, setWachtwoord] = useState('')
  const [bezig, setBezig] = useState(false)
  const [fout, setFout] = useState<string | null>(null)
  const [verlopen, setVerlopen] = useState(false)

  async function verstuur(e: FormEvent) {
    e.preventDefault()
    if (bezig) return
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
      <p className="ptd-tekst">Daarna ben je meteen ingelogd; andere toestellen worden uitgelogd.</p>
      <WachtwoordVeld id="wachtwoord" label="Nieuw wachtwoord" waarde={wachtwoord} onWijzig={setWachtwoord} nieuw />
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

function EmailVeld({ id, waarde, onWijzig }: { id: string; waarde: string; onWijzig: (v: string) => void }) {
  return (
    <div className="ptd-veld">
      <label htmlFor={id}>E-mailadres</label>
      <input id={id} className="ptd-invoer" type="email" inputMode="email" autoComplete="email" maxLength={254} required value={waarde} onChange={(e) => onWijzig(e.target.value)} />
    </div>
  )
}

/** Een veld met Toon/Verberg; bij een nieuw wachtwoord een vinkje per eis terwijl je typt. */
export function WachtwoordVeld({ id, label, waarde, onWijzig, nieuw, cijfers = false }: { id: string; label: string; waarde: string; onWijzig: (v: string) => void; nieuw: boolean; cijfers?: boolean }) {
  const [zien, setZien] = useState(false)
  const eisen = nieuw ? wachtwoordEisen(waarde) : []
  return (
    <div className="ptd-veld">
      <label htmlFor={id}>{label}</label>
      <div className="ptd-wachtwoord">
        <input
          id={id}
          type={zien ? 'text' : 'password'}
          inputMode={cijfers ? 'numeric' : undefined}
          autoComplete={nieuw ? 'new-password' : 'current-password'}
          minLength={nieuw ? WACHTWOORD_MIN : undefined}
          aria-describedby={nieuw ? `${id}-eisen` : undefined}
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
      {nieuw ? (
        <ul id={`${id}-eisen`} className="ptd-eisen">
          {eisen.map((e) => (
            <li key={e.tekst} data-ok={e.ok || undefined}>
              <Check size={14} aria-hidden />
              {e.tekst}
              <span className="sr-only">{e.ok ? ' (klopt)' : ' (nog niet)'}</span>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  )
}
