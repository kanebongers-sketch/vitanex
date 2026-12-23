'use client'

import { useEffect, useState } from 'react'
import { Bell, BellOff } from 'lucide-react'
import { isIos } from '@/lib/club/ledenapp-pwa/installeren'
import { pushStand, sleutelNaarBytes, type PushStand } from '@/lib/club/push/toestel'

// Meldingen op de telefoon (besluit Kane 23-12-2026). Elke werkdag 's ochtends
// een korte melding als er iets openstaat: leads opvolgen, startmeting, intake,
// verlenggesprek. Toestemming vragen gebeurt alleen na een tik.

const SW_PAD = '/api/pt/sw'

interface Props {
  code: string
  /** Publieke VAPID-sleutel; null = meldingen staan (nog) uit op de server. */
  sleutel: string | null
}

function leesStand(): PushStand {
  const nav = window.navigator as Navigator & { standalone?: boolean }
  const standalone = window.matchMedia('(display-mode: standalone)').matches || nav.standalone === true
  return pushStand({
    heeftServiceWorker: 'serviceWorker' in nav,
    heeftPushManager: 'PushManager' in window,
    heeftNotification: 'Notification' in window,
    ios: isIos({ userAgent: nav.userAgent, platform: nav.platform, maxTouchPoints: nav.maxTouchPoints, standalone }),
    standalone,
    toestemming: 'Notification' in window ? Notification.permission : null,
  })
}

async function registratie(scope: string): Promise<ServiceWorkerRegistration> {
  const bestaand = await navigator.serviceWorker.getRegistration(scope)
  if (bestaand) return bestaand
  await navigator.serviceWorker.register(SW_PAD, { scope, updateViaCache: 'none' })
  return navigator.serviceWorker.ready
}

async function stuur(code: string, methode: 'POST' | 'DELETE', body: unknown): Promise<boolean> {
  try {
    const res = await fetch(`/api/pt/${encodeURIComponent(code)}/push`, { method: methode, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), cache: 'no-store' })
    return res.ok
  } catch {
    return false
  }
}

export function PushMeldingen({ code, sleutel }: Props) {
  const scope = `/${code}`
  const [stand, zetStand] = useState<PushStand | null>(null)
  const [aan, zetAan] = useState(false)
  const [bezig, zetBezig] = useState(false)
  const [fout, zetFout] = useState<string | null>(null)

  useEffect(() => {
    if (!sleutel) return
    let weg = false
    const s = leesStand()
    void (async () => {
      let heeft = false
      if (s === 'kan') {
        const reg = await navigator.serviceWorker.getRegistration(scope).catch(() => undefined)
        heeft = !!(await reg?.pushManager.getSubscription().catch(() => null))
      }
      if (weg) return
      zetStand(s)
      zetAan(heeft && Notification.permission === 'granted')
    })()
    return () => {
      weg = true
    }
  }, [sleutel, scope])

  if (!sleutel || stand === null || stand === 'geen-ondersteuning') return null

  async function aanzetten() {
    if (!sleutel) return
    zetBezig(true)
    zetFout(null)
    try {
      const keuze = await Notification.requestPermission()
      if (keuze !== 'granted') {
        if (keuze === 'denied') zetStand('geweigerd')
        return
      }
      const reg = await registratie(scope)
      const oud = await reg.pushManager.getSubscription()
      if (oud) await oud.unsubscribe().catch(() => false)
      const ab = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: sleutelNaarBytes(sleutel) })
      if (await stuur(code, 'POST', ab.toJSON())) zetAan(true)
      else {
        await ab.unsubscribe().catch(() => false)
        zetFout('Meldingen aanzetten is niet gelukt. Probeer het opnieuw.')
      }
    } catch {
      zetFout('Dit toestel kon geen meldingen aanzetten.')
    } finally {
      zetBezig(false)
    }
  }

  async function uitzetten() {
    zetBezig(true)
    zetFout(null)
    try {
      const reg = await navigator.serviceWorker.getRegistration(scope)
      const ab = (await reg?.pushManager.getSubscription()) ?? null
      await stuur(code, 'DELETE', { endpoint: ab?.endpoint ?? null })
      if (ab) await ab.unsubscribe().catch(() => false)
      zetAan(false)
    } finally {
      zetBezig(false)
    }
  }

  return (
    <section className="ptd-sectie ptd-push" aria-labelledby="ptd-push-kop">
      <div className="ptd-sectiekop">
        <h2 id="ptd-push-kop">Meldingen</h2>
        <span>{aan ? 'staan aan' : 'werkdagen, 1 per dag'}</span>
      </div>
      {stand === 'ios-beginscherm' ? (
        <p className="ptd-hint">
          Meldingen op een iPhone werken alleen vanaf je beginscherm: tik in Safari op Delen en kies &quot;Zet op beginscherm&quot;. Open de app daarna vanaf je beginscherm en zet hier meldingen aan.
        </p>
      ) : stand === 'geweigerd' ? (
        <p className="ptd-hint">Meldingen zijn op dit toestel geblokkeerd. Zet ze aan in de instellingen van je telefoon (meldingen voor deze app of website).</p>
      ) : aan ? (
        <div className="ptd-push-rij">
          <p className="ptd-hint">Je krijgt op werkdagen &apos;s ochtends een melding als er iets openstaat: leads opvolgen, een startmeting, intake of verlenggesprek.</p>
          <button type="button" className="ptd-knop ptd-knop--klein" onClick={() => void uitzetten()} disabled={bezig}>
            <BellOff size={14} strokeWidth={2.2} aria-hidden /> Uitzetten
          </button>
        </div>
      ) : (
        <div className="ptd-push-rij">
          <p className="ptd-hint">Krijg op werkdagen &apos;s ochtends één melding als er iets openstaat. Nooit met namen van klanten of leads.</p>
          <button type="button" className="ptd-knop ptd-knop--primair" onClick={() => void aanzetten()} disabled={bezig}>
            <Bell size={15} strokeWidth={2.2} aria-hidden /> {bezig ? 'Bezig' : 'Meldingen aanzetten'}
          </button>
        </div>
      )}
      {fout ? <p className="ptd-fout" role="alert">{fout}</p> : null}
    </section>
  )
}
