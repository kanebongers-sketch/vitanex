'use client'

import { useEffect, useState, type FormEvent } from 'react'
import { Check, Circle } from 'lucide-react'
import { wachtwoordEisen } from '@/lib/lifeos/leads/leads'
import { tokenUitHash } from '@/lib/lifeos/leads/maillink-regels'
import { toegangPost } from './post'
import { WachtwoordVeld } from './WachtwoordVeld'

// Een scherm, drie standen: inloggen, wachtwoord vergeten, en een wachtwoord
// kiezen met de link uit de mail (het token staat achter de #).

type Stand = { soort: 'inloggen' } | { soort: 'vergeten' } | { soort: 'verstuurd' } | { soort: 'kiezen'; token: string; naam: string; inlognaam: string }

/** Waar de melding komt te staan: bij het veld waar hij over gaat, of bovenaan. */
type FoutPlek = 'boven' | 'naam' | 'wachtwoord' | 'nogmaals'

export function InlogScherm({ magMailen, naar }: { magMailen: boolean; naar: string }) {
  const [stand, setStand] = useState<Stand>({ soort: 'inloggen' })
  const [fout, setFout] = useState<{ tekst: string; bij: FoutPlek } | null>(null)
  const [bezig, setBezig] = useState(false)
  const [wachtwoord, setWachtwoord] = useState('')

  useEffect(() => {
    const token = tokenUitHash(window.location.hash)
    if (!token) return
    // Het token meteen uit de adresbalk, zodat het niet in de geschiedenis blijft staan.
    window.history.replaceState(null, '', window.location.pathname)
    let weg = false
    void toegangPost('link', { token }).then((r) => {
      if (weg) return
      if (r.ok) setStand({ soort: 'kiezen', token, naam: String(r.data.naam ?? ''), inlognaam: String(r.data.inlognaam ?? '') })
      else setFout({ tekst: r.fout, bij: 'boven' })
    })
    return () => { weg = true }
  }, [])

  function ga(s: Stand) {
    setFout(null)
    setWachtwoord('')
    setStand(s)
  }

  async function verstuur(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    if (bezig) return
    const f = new FormData(e.currentTarget)
    if (stand.soort === 'kiezen' && f.get('wachtwoord') !== f.get('nogmaals')) {
      setFout({ tekst: 'De twee wachtwoorden zijn niet gelijk.', bij: 'nogmaals' })
      return
    }
    setBezig(true)
    setFout(null)
    const r = stand.soort === 'kiezen'
      ? await toegangPost('wachtwoord', { token: stand.token, wachtwoord: f.get('wachtwoord') })
      : await toegangPost(stand.soort, { naam: f.get('naam'), wachtwoord: f.get('wachtwoord') })
    if (!r.ok) setFout({ tekst: r.fout, bij: stand.soort === 'vergeten' ? 'naam' : 'wachtwoord' })
    else if (stand.soort === 'vergeten') ga({ soort: 'verstuurd' })
    else {
      // Een volledige pagina: zo begint de app schoon met de nieuwe sessie.
      window.location.assign(naar)
      return
    }
    setBezig(false)
  }

  if (stand.soort === 'verstuurd') {
    return (
      <section className="ptd-form ptd-smal pa-inlog" aria-labelledby="pa-inlog-kop">
        <h2 id="pa-inlog-kop">Kijk in je mail</h2>
        <p role="status">Als dit adres bij ons bekend is, staat er nu een link in je mail. Die werkt een uur. Niets gekregen? Kijk bij ongewenste mail of vraag je clubmanager.</p>
        <button type="button" className="ptd-knop" onClick={() => ga({ soort: 'inloggen' })}>Terug naar inloggen</button>
      </section>
    )
  }

  const kiezen = stand.soort === 'kiezen'
  const titel = kiezen ? `Hoi ${stand.naam.split(' ')[0]}, kies je wachtwoord` : stand.soort === 'vergeten' ? 'Wachtwoord vergeten' : 'Inloggen'
  const foutBij = (plek: FoutPlek) => (fout?.bij === plek ? fout.tekst : null)
  return (
    <form key={stand.soort} className="ptd-form ptd-smal pa-inlog" onSubmit={(e) => void verstuur(e)} aria-labelledby="pa-inlog-kop">
      <h2 id="pa-inlog-kop">{titel}</h2>
      {foutBij('boven') ? <p className="ptd-fout" role="alert">{foutBij('boven')}</p> : null}
      <div className="ptd-veld">
        <label htmlFor="pa-inlog-naam">{kiezen ? 'Je logt in met' : 'E-mailadres'}</label>
        <input id="pa-inlog-naam" className="ptd-invoer" name="naam" type={stand.soort === 'vergeten' ? 'email' : 'text'} inputMode="email" autoComplete="username" autoCapitalize="none" spellCheck={false}
          required readOnly={kiezen} defaultValue={kiezen ? stand.inlognaam : ''} aria-invalid={foutBij('naam') ? true : undefined}
          aria-describedby={foutBij('naam') ? 'pa-inlog-fout' : stand.soort === 'inloggen' ? 'pa-inlog-hulp' : undefined} />
        {stand.soort === 'inloggen' ? <p id="pa-inlog-hulp" className="ptd-hint">Clubcomputer? Vul de naam van de club in.</p> : null}
        {foutBij('naam') ? <p id="pa-inlog-fout" className="ptd-fout" role="alert">{foutBij('naam')}</p> : null}
      </div>
      {stand.soort !== 'vergeten' ? (
        <WachtwoordVeld naam="wachtwoord" label={kiezen ? 'Nieuw wachtwoord' : 'Wachtwoord'} autoComplete={kiezen ? 'new-password' : 'current-password'}
          waarde={wachtwoord} onWaarde={setWachtwoord} fout={foutBij('wachtwoord')} uitlegId={kiezen ? 'pa-inlog-eisen' : undefined} />
      ) : null}
      {kiezen ? (
        <>
          <ul id="pa-inlog-eisen" className="pa-eisen" aria-label="Eisen aan je wachtwoord">
            {wachtwoordEisen(wachtwoord).map((eis) => (
              <li key={eis.tekst} data-ok={eis.ok ? '' : undefined}>
                {eis.ok ? <Check aria-hidden size={16} /> : <Circle aria-hidden size={16} />}
                <span>{eis.tekst}{eis.ok ? <span className="sr-only"> (goed)</span> : null}</span>
              </li>
            ))}
          </ul>
          <WachtwoordVeld naam="nogmaals" label="Nog een keer" autoComplete="new-password" fout={foutBij('nogmaals')} />
        </>
      ) : null}
      <div className="ptd-acties">
        <button type="submit" className="ptd-knop ptd-knop--primair" disabled={bezig}>{bezig ? 'Bezig' : kiezen ? 'Opslaan en inloggen' : stand.soort === 'vergeten' ? 'Stuur een link' : 'Inloggen'}</button>
        {stand.soort === 'inloggen' && magMailen ? <button type="button" className="ptd-tekstknop" onClick={() => ga({ soort: 'vergeten' })}>Wachtwoord vergeten</button> : null}
        {stand.soort === 'vergeten' ? <button type="button" className="ptd-tekstknop" onClick={() => ga({ soort: 'inloggen' })}>Terug</button> : null}
      </div>
      {stand.soort === 'inloggen' ? <p className="ptd-hint">Nog geen account{magMailen ? '' : ' of je wachtwoord vergeten'}? Je clubmanager stuurt je een link.</p> : null}
    </form>
  )
}
