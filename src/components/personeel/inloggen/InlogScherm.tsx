'use client'

import { useEffect, useState, type FormEvent } from 'react'
import { wachtwoordEisen } from '@/lib/lifeos/leads/leads'
import { tokenUitHash } from '@/lib/lifeos/leads/maillink-regels'
import { toegangPost } from './post'

// Een scherm, drie standen: inloggen, wachtwoord vergeten, en een wachtwoord
// kiezen met de link uit de mail (het token staat achter de #).

type Stand = { soort: 'inloggen' } | { soort: 'vergeten' } | { soort: 'verstuurd' } | { soort: 'kiezen'; token: string; naam: string; inlognaam: string }

export function InlogScherm({ magMailen, naar }: { magMailen: boolean; naar: string }) {
  const [stand, setStand] = useState<Stand>({ soort: 'inloggen' })
  const [fout, setFout] = useState<string | null>(null)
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
      else setFout(r.fout)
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
      setFout('De twee wachtwoorden zijn niet gelijk.')
      return
    }
    setBezig(true)
    setFout(null)
    const r = stand.soort === 'kiezen'
      ? await toegangPost('wachtwoord', { token: stand.token, wachtwoord: f.get('wachtwoord') })
      : await toegangPost(stand.soort, { naam: f.get('naam'), wachtwoord: f.get('wachtwoord') })
    if (!r.ok) setFout(r.fout)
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
      <section className="ptd-form ptd-smal" aria-labelledby="pa-inlog-kop">
        <h2 id="pa-inlog-kop">Kijk in je mail</h2>
        <p role="status">Als dit adres bij ons bekend is, staat er nu een link in je mail. Die werkt een uur. Niets gekregen? Kijk bij ongewenste mail of vraag je clubmanager.</p>
        <button type="button" className="ptd-knop" onClick={() => ga({ soort: 'inloggen' })}>Terug naar inloggen</button>
      </section>
    )
  }

  const kiezen = stand.soort === 'kiezen'
  const titel = kiezen ? `Hoi ${stand.naam.split(' ')[0]}, kies je wachtwoord` : stand.soort === 'vergeten' ? 'Wachtwoord vergeten' : 'Inloggen'
  const foutId = fout ? 'pa-inlog-fout' : undefined
  return (
    <form key={stand.soort} className="ptd-form ptd-smal" onSubmit={(e) => void verstuur(e)} aria-labelledby="pa-inlog-kop">
      <h2 id="pa-inlog-kop">{titel}</h2>
      <label className="ptd-veld">
        <span>{stand.soort === 'inloggen' ? 'E-mailadres (clubcomputer: naam van de club)' : kiezen ? 'Je logt in met' : 'E-mailadres'}</span>
        <input className="ptd-invoer" name="naam" type={stand.soort === 'vergeten' ? 'email' : 'text'} inputMode="email" autoComplete="username" autoCapitalize="none" spellCheck={false}
          required readOnly={kiezen} defaultValue={kiezen ? stand.inlognaam : ''} aria-describedby={foutId} />
      </label>
      {stand.soort !== 'vergeten' ? (
        <label className="ptd-veld">
          <span>{kiezen ? 'Nieuw wachtwoord' : 'Wachtwoord'}</span>
          <input className="ptd-invoer" name="wachtwoord" type="password" required maxLength={128} autoComplete={kiezen ? 'new-password' : 'current-password'}
            value={wachtwoord} onChange={(e) => setWachtwoord(e.target.value)} aria-describedby={foutId} />
        </label>
      ) : null}
      {kiezen ? (
        <>
          <ul className="ptd-hint" aria-label="Eisen aan je wachtwoord">
            {wachtwoordEisen(wachtwoord).map((eis) => <li key={eis.tekst} className={eis.ok ? 'pa-status-af' : undefined}>{eis.ok ? '✓ ' : ''}{eis.tekst}</li>)}
          </ul>
          <label className="ptd-veld">
            <span>Nog een keer</span>
            <input className="ptd-invoer" name="nogmaals" type="password" required maxLength={128} autoComplete="new-password" />
          </label>
        </>
      ) : null}
      {fout ? <p id="pa-inlog-fout" className="ptd-fout" role="alert">{fout}</p> : null}
      <div className="ptd-acties">
        <button type="submit" className="ptd-knop ptd-knop--primair" disabled={bezig}>{bezig ? 'Bezig…' : kiezen ? 'Opslaan en inloggen' : stand.soort === 'vergeten' ? 'Stuur een link' : 'Inloggen'}</button>
        {stand.soort === 'inloggen' && magMailen ? <button type="button" className="ptd-tekstknop" onClick={() => ga({ soort: 'vergeten' })}>Wachtwoord vergeten</button> : null}
        {stand.soort === 'vergeten' ? <button type="button" className="ptd-tekstknop" onClick={() => ga({ soort: 'inloggen' })}>Terug</button> : null}
      </div>
      {stand.soort === 'inloggen' ? <p className="ptd-hint">Nog geen account{magMailen ? '' : ' of je wachtwoord vergeten'}? Je clubmanager stuurt je een link.</p> : null}
    </form>
  )
}
