// ─── PT-app, push: sleutels en schakelaar uit de omgeving (PUUR) ────────────
// Eigen instellingen voor de PT-app, met de VAPID-sleutels van Club als
// terugval (een sleutelpaar is niet aan een domein gebonden):
//   PT_VAPID_PUBLIC_KEY / PT_VAPID_PRIVATE_KEY / PT_VAPID_SUBJECT
//   (anders CLUB_VAPID_PUBLIC_KEY / CLUB_VAPID_PRIVATE_KEY / CLUB_VAPID_SUBJECT)
//   PT_PUSH_ACTIEF = '1' zet versturen aan (standaard uit).
// De controle van de sleutels zelf staat in `@/lib/club/push/sleutels`.

import { naarB64u } from '@/lib/club/push/base64url'
import { leesVapidSleutels } from '@/lib/club/push/sleutels'
import type { VapidSleutels } from '@/lib/club/push/vapid'

type Omgeving = Record<string, string | undefined>

function kies(env: Omgeving, pt: string, club: string): string | undefined {
  const eigen = env[pt]?.trim()
  return eigen ? eigen : env[club]
}

export function ptVapidSleutels(env: Omgeving): VapidSleutels | null {
  return leesVapidSleutels({
    CLUB_VAPID_PUBLIC_KEY: kies(env, 'PT_VAPID_PUBLIC_KEY', 'CLUB_VAPID_PUBLIC_KEY'),
    CLUB_VAPID_PRIVATE_KEY: kies(env, 'PT_VAPID_PRIVATE_KEY', 'CLUB_VAPID_PRIVATE_KEY'),
    CLUB_VAPID_SUBJECT: kies(env, 'PT_VAPID_SUBJECT', 'CLUB_VAPID_SUBJECT'),
  })
}

export function ptPushActief(env: Omgeving): boolean {
  return env.PT_PUSH_ACTIEF?.trim() === '1'
}

/** De publieke sleutel voor de browser, alleen als push aan staat en de sleutels kloppen. */
export function ptPubliekeSleutel(env: Omgeving): string | null {
  if (!ptPushActief(env)) return null
  const s = ptVapidSleutels(env)
  return s ? naarB64u(s.publiek) : null
}
