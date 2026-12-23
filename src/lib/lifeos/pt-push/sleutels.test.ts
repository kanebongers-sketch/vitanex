import { createECDH } from 'node:crypto'
import { describe, expect, test } from 'vitest'
import { naarB64u } from '@/lib/club/push/base64url'
import { ptPubliekeSleutel, ptVapidSleutels } from './sleutels'

function paar() {
  const e = createECDH('prime256v1')
  e.generateKeys()
  return { publiek: naarB64u(e.getPublicKey()), prive: naarB64u(e.getPrivateKey()) }
}

describe('PT-push sleutels', () => {
  test('eigen PT-sleutels gaan voor, Club is de terugval', () => {
    const pt = paar()
    const club = paar()
    const env = {
      PT_VAPID_PUBLIC_KEY: pt.publiek, PT_VAPID_PRIVATE_KEY: pt.prive, PT_VAPID_SUBJECT: 'mailto:pt@fitfactorypt.nl',
      CLUB_VAPID_PUBLIC_KEY: club.publiek, CLUB_VAPID_PRIVATE_KEY: club.prive, CLUB_VAPID_SUBJECT: 'mailto:club@aiyourgym.com',
    }
    expect(naarB64u(ptVapidSleutels(env)!.publiek)).toBe(pt.publiek)
    const alleenClub = { CLUB_VAPID_PUBLIC_KEY: club.publiek, CLUB_VAPID_PRIVATE_KEY: club.prive, CLUB_VAPID_SUBJECT: 'mailto:club@aiyourgym.com' }
    expect(naarB64u(ptVapidSleutels(alleenClub)!.publiek)).toBe(club.publiek)
  })

  test('zonder PT_PUSH_ACTIEF geen sleutel voor de browser', () => {
    const c = paar()
    const env = { CLUB_VAPID_PUBLIC_KEY: c.publiek, CLUB_VAPID_PRIVATE_KEY: c.prive, CLUB_VAPID_SUBJECT: 'mailto:x@y.nl' }
    expect(ptPubliekeSleutel(env)).toBeNull()
    expect(ptPubliekeSleutel({ ...env, PT_PUSH_ACTIEF: '1' })).toBe(c.publiek)
    expect(ptPubliekeSleutel({ PT_PUSH_ACTIEF: '1' })).toBeNull()
  })
})
