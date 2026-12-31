// ─── Personeelsapp: wie is er binnen (SERVER-ONLY) ──────────────────────────
// Twee manieren om binnen te zijn:
//  1. Een eigen account (pa_accounts): medewerker of clubcomputer. Alleen als de
//     app live staat; functie en clubs komen vers uit de database.
//  2. Kane, via de beheerder-sessie van de PT-app. Die ziet alles en kan met
//     "Bekijk als" elke laag proberen (cookie, alleen minder rechten).
// Iedereen anders: het inlogscherm als de app live is, anders een 404.

import { cache } from 'react'
import { cookies } from 'next/headers'
import { notFound, redirect } from 'next/navigation'
import { createLifeosAdminClient, lifeosUserId } from '@/lib/lifeos/admin'
import { ptSessie } from '@/lib/lifeos/pt-dashboard/sessie'
import { leesWie } from './accounts'
import type { Sessie } from './afscherming'
import { testSessie } from './club-keuze'
import { ALS_COOKIE, SESSIE_COOKIE } from './cookies'
import type { UitPerClub } from './instellingen'
import { leesLaag } from './lagen'
import { INLOG_PAD, LIVE } from './paden'

export interface Toegang {
  naam: string
  sessie: Sessie
  /** De eigen pagina in de PT-app, of null. */
  ptCode: string | null
  /** Kane met de beheerder-sessie: mag "Bekijk als" gebruiken. */
  kane: boolean
  /** Wat elke club heeft uitgezet; `openPagina` vult dit in. */
  uit?: UitPerClub
}

export const huidigeToegang = cache(async (): Promise<Toegang | null> => {
  try {
    const admin = createLifeosAdminClient()
    return (LIVE ? await metAccount(admin) : null) ?? (await alsBeheerder(admin))
  } catch {
    // Geen database of instellingen: dicht, nooit open.
    return null
  }
})

type Admin = ReturnType<typeof createLifeosAdminClient>

async function metAccount(admin: Admin): Promise<Toegang | null> {
  const token = (await cookies()).get(SESSIE_COOKIE)?.value
  const wie = token ? await leesWie(admin, lifeosUserId(), token, new Date()) : null
  if (!wie) return null
  let ptCode: string | null = null
  if (wie.ptLinkId) {
    const { data } = await admin.from('pt_lead_links').select('code').eq('user_id', lifeosUserId()).eq('persoon_id', wie.ptLinkId).eq('actief', true).maybeSingle()
    ptCode = (data as { code: string } | null)?.code ?? null
  }
  return { naam: wie.naam, sessie: wie.sessie, ptCode, kane: false }
}

async function alsBeheerder(admin: Admin): Promise<Toegang | null> {
  const { data, error } = await admin.from('pt_lead_links').select('code').eq('user_id', lifeosUserId()).eq('rol', 'beheerder').eq('actief', true)
  if (error || !data) return null
  for (const r of data as { code: string }[]) {
    const s = await ptSessie(r.code)
    if (s?.ingelogd && s.link.rol === 'beheerder') {
      return { naam: s.link.naam, ptCode: s.link.code, kane: true, sessie: testSessie(leesLaag((await cookies()).get(ALS_COOKIE)?.value)) }
    }
  }
  return null
}

/** Voor elke pagina: wie is het, of het inlogscherm (live) of een 404 (test). */
export async function eisToegang(): Promise<Toegang> {
  const t = await huidigeToegang()
  if (t) return t
  if (LIVE) redirect(INLOG_PAD)
  notFound()
}
