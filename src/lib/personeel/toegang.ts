// ─── Personeelsapp: wie mag de testomgeving in (SERVER-ONLY) ────────────────
// fitfactorypt.nl/testomgeving is tot de livegang alleen voor Kane (opdracht
// Kane 29-12-2026). Geen eigen login: de testomgeving telt alleen als dit
// toestel ingelogd is op een beheerder-link van de PT-app (Kane logt daar in
// met zijn hoofdaccount). Iedereen anders krijgt een 404, ook eigenaren.

import { cache } from 'react'
import { notFound } from 'next/navigation'
import { createLifeosAdminClient, lifeosUserId } from '@/lib/lifeos/admin'
import { ptSessie } from '@/lib/lifeos/pt-dashboard/sessie'

export interface TestToegang {
  naam: string
  /** De PT-app van de beheerder, voor de link terug. */
  ptCode: string
}

export const testToegang = cache(async (): Promise<TestToegang | null> => {
  try {
    return await zoekBeheerder()
  } catch {
    // Geen database of instellingen: dicht, nooit open.
    return null
  }
})

async function zoekBeheerder(): Promise<TestToegang | null> {
  const admin = createLifeosAdminClient()
  const { data, error } = await admin
    .from('pt_lead_links')
    .select('code')
    .eq('user_id', lifeosUserId())
    .eq('rol', 'beheerder')
    .eq('actief', true)
  if (error || !data) return null
  for (const r of data as { code: string }[]) {
    const s = await ptSessie(r.code)
    if (s?.ingelogd && s.link.rol === 'beheerder') return { naam: s.link.naam, ptCode: s.link.code }
  }
  return null
}

/** Voor elke pagina van de testomgeving: Kane, of een 404. */
export async function eisTestToegang(): Promise<TestToegang> {
  const t = await testToegang()
  if (!t) notFound()
  return t
}
