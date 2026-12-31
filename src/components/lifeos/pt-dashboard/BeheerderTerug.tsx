'use client'

import { useEffect } from 'react'
import { usePathname } from 'next/navigation'
import { authFetch } from '@/lib/auth/auth-fetch'
import { magOpnieuw } from '@/lib/personeel/beheerder-terug'

// De beheerder-sessie van Kane leeft 12 uur. /kane vernieuwt hem vanzelf, maar
// /testomgeving gaf daarna een 404 terwijl hij nog gewoon in zijn hoofdaccount
// zat. Dit eiland op de 404 vraagt de server om een nieuwe sessie en laadt de
// pagina opnieuw. De server beslist (founder-gate); voor ieder ander verandert
// er niets: die ziet dezelfde 404, zonder hint dat de pagina bestaat.

const SLEUTEL = 'pa_beheerder_terug'

export function BeheerderTerug() {
  const pad = usePathname()

  useEffect(() => {
    // Een keer per minuut, anders blijft een adres dat echt niet bestaat herladen.
    try {
      if (!magOpnieuw(pad, sessionStorage.getItem(SLEUTEL), Date.now())) return
      sessionStorage.setItem(SLEUTEL, String(Date.now()))
    } catch {
      return
    }
    authFetch('/api/lifeos/pt-app/sessie', { method: 'POST' })
      .then((res) => {
        if (res.ok) window.location.reload()
      })
      .catch(() => {
        // Geen verbinding: de 404 blijft staan, vernieuwen probeert het opnieuw.
      })
  }, [pad])

  return null
}
