'use client'

import { useState, type FormEvent } from 'react'
import { useRouter } from 'next/navigation'
import { Foutmelding } from '@/components/lifeos/os/Foutmelding'
import { ptApi } from './api'

// Eenmalig na het inloggen, zolang er geen e-mailadres bij het account staat
// (besluit Kane 26-12-2026: "Dit mogen ze zelf de eerste keer invoeren"). Daar
// komt de link als het wachtwoord vergeten is. Wijzigen doet daarna Kane.

const leesOk = (r: unknown): true | null => (typeof r === 'object' && r !== null && (r as { ok?: unknown }).ok === true ? true : null)

export function EmailPoort({ code }: { code: string }) {
  const router = useRouter()
  const [email, setEmail] = useState('')
  const [bezig, setBezig] = useState(false)
  const [fout, setFout] = useState<string | null>(null)

  async function opslaan(e: FormEvent) {
    e.preventDefault()
    if (bezig) return
    setBezig(true)
    setFout(null)
    const uit = await ptApi(code, 'email', 'POST', { email }, leesOk)
    setBezig(false)
    if (!uit.ok) return setFout(uit.fout)
    router.refresh()
  }

  return (
    <form onSubmit={(e) => void opslaan(e)} className="ptd-form ptd-smal" aria-labelledby="email-kop">
      <h3 id="email-kop">Vul je e-mailadres in</h3>
      <p className="ptd-tekst">Een keer. Ben je je wachtwoord vergeten, dan krijg je hier een link om een nieuw te kiezen.</p>
      <div className="ptd-veld">
        <label htmlFor="eigen-email">E-mailadres</label>
        <input
          id="eigen-email"
          className="ptd-invoer"
          type="email"
          inputMode="email"
          autoComplete="email"
          maxLength={254}
          required
          value={email}
          onChange={(e) => setEmail(e.target.value)}
        />
      </div>
      <div>
        <button type="submit" className="ptd-knop ptd-knop--primair" disabled={bezig}>{bezig ? 'Opslaan…' : 'Opslaan'}</button>
      </div>
      {fout ? <Foutmelding bericht={fout} /> : null}
    </form>
  )
}
