// Routetests voor de inlogflows van de PT-app: een maillink aanvragen (altijd
// hetzelfde antwoord), met de link een wachtwoord kiezen, inloggen met wachtwoord
// (of nog een oude pincode), wachtwoord wijzigen, het eigen e-mailadres invullen
// en de beheerder via zijn hoofdaccount. De logica eronder (pin, blokkades,
// sessies, maillinks) staat in links.test.ts; hier gaat het om wat de routes
// doen: statuscodes, de cookie, wat er gemaild wordt en de herkomstcontrole.

import { beforeEach, describe, expect, it, vi } from 'vitest'
import { NextRequest, NextResponse } from 'next/server'

const links = vi.hoisted(() => ({ vindLink: vi.fn(), sessieGeldig: vi.fn(), maakEersteAccount: vi.fn(), logIn: vi.fn(), wijzigWachtwoord: vi.fn(), startBeheerSessie: vi.fn() }))
const mail = vi.hoisted(() => ({ maakMaillink: vi.fn(), gebruikMaillink: vi.fn(), verstuur: vi.fn(), update: vi.fn() }))
vi.mock('@/lib/lifeos/leads/maillink', () => ({ maakMaillink: mail.maakMaillink, gebruikMaillink: mail.gebruikMaillink }))
vi.mock('resend', () => ({ Resend: class { emails = { send: mail.verstuur } } }))
vi.mock('next/server', async (orig) => ({ ...(await orig<typeof import('next/server')>()), after: (f: () => Promise<void>) => f() }))
vi.mock('@/lib/lifeos/leads/links', async (importOriginal) => ({ ...(await importOriginal<typeof import('./links')>()), ...links }))
const admin = vi.hoisted(() => ({ vereisLifeosToegang: vi.fn() }))
const keten = { update: (w: unknown) => (mail.update(w), keten), eq: () => keten, is: () => keten, select: () => Promise.resolve({ data: [{ id: 'p' }], error: null }) }
vi.mock('@/lib/lifeos/admin', () => ({ createLifeosAdminClient: () => ({ from: () => keten }), vereisLifeosToegang: admin.vereisLifeosToegang }))
vi.mock('@/lib/utils/rate-limit', () => ({ isRateLimited: () => false }))

import { POST as maillinkRoute } from '@/app/api/pt/[code]/maillink/route'
import { POST as nieuwRoute } from '@/app/api/pt/[code]/nieuw-wachtwoord/route'
import { POST as emailRoute } from '@/app/api/pt/[code]/email/route'
import { POST as eersteRoute } from '@/app/api/pt/[code]/eerste-keer/route'
import { POST as inloggenRoute } from '@/app/api/pt/[code]/inloggen/route'
import { POST as wachtwoordRoute } from '@/app/api/pt/[code]/wachtwoord/route'
import { POST as beheerSessieRoute } from '@/app/api/lifeos/pt-app/sessie/route'
import { sessieCookieNaam } from './pin'

const JOEY = { rol: 'pt', userId: 'u', persoonId: 'p', code: 'joey', naam: 'Joey', pinStatus: 'geen', pinHash: null, mislukt: 0, geblokkeerdTot: null, blokkades: 0, wachtwoord: true, email: null as string | null, clubs: [] }
const zelf = { 'sec-fetch-site': 'same-origin' }
const req = (pad: string, body: unknown, koppen: Record<string, string> = zelf) =>
  new NextRequest(`https://fitfactorypt.nl${pad}`, { method: 'POST', body: JSON.stringify(body), headers: { 'content-type': 'application/json', ...koppen } })
const ctx = (code: string) => ({ params: Promise.resolve({ code }) })
const json = async (r: Response) => (await r.json()) as Record<string, unknown>

beforeEach(() => {
  vi.clearAllMocks()
  links.vindLink.mockResolvedValue(JOEY)
  links.sessieGeldig.mockResolvedValue(true)
  mail.verstuur.mockResolvedValue({ error: null })
  vi.stubEnv('PT_MAIL_VAN', 'Fit Factory PT <pt@voorbeeld.nl>')
  vi.stubEnv('RESEND_API_KEY', 're_test')
})

describe('maillink aanvragen', () => {
  it('altijd hetzelfde antwoord, met of zonder mail', async () => {
    mail.maakMaillink.mockResolvedValue({ staat: 'niets' })
    const zonder = await maillinkRoute(req('/api/pt/joey/maillink', {}), ctx('joey'))
    mail.maakMaillink.mockResolvedValue({ staat: 'mail', email: 'joey@voorbeeld.nl', token: 'T'.repeat(43), eerste: true })
    const met = await maillinkRoute(req('/api/pt/joey/maillink', {}), ctx('joey'))
    expect([zonder.status, met.status]).toEqual([200, 200])
    expect(await json(zonder)).toEqual(await json(met))
    expect(mail.verstuur).toHaveBeenCalledTimes(1)
  })
  it('de mail bevat alleen de link naar de eigen pagina, met het token na de #', async () => {
    mail.maakMaillink.mockResolvedValue({ staat: 'mail', email: 'joey@voorbeeld.nl', token: 'T'.repeat(43), eerste: false })
    await maillinkRoute(req('/api/pt/joey/maillink', {}), ctx('joey'))
    const verstuurd = mail.verstuur.mock.calls[0][0] as { to: string; text: string }
    expect(verstuurd.to).toBe('joey@voorbeeld.nl')
    expect(verstuurd.text).toContain(`/joey#nieuw=${'T'.repeat(43)}`)
  })
  it('zonder afzender 503; vreemde site 403; beheerder 403; nooit een link gemaakt', async () => {
    vi.stubEnv('PT_MAIL_VAN', '')
    expect((await maillinkRoute(req('/api/pt/joey/maillink', {}), ctx('joey'))).status).toBe(503)
    vi.stubEnv('PT_MAIL_VAN', 'Fit Factory PT <pt@voorbeeld.nl>')
    expect((await maillinkRoute(req('/api/pt/joey/maillink', {}, { 'sec-fetch-site': 'cross-site' }), ctx('joey'))).status).toBe(403)
    links.vindLink.mockResolvedValue({ ...JOEY, rol: 'beheerder' })
    expect((await maillinkRoute(req('/api/pt/kane/maillink', {}), ctx('kane'))).status).toBe(403)
    expect(mail.maakMaillink).not.toHaveBeenCalled()
  })
})

describe('nieuw wachtwoord met de maillink', () => {
  const token = 'A'.repeat(43)
  it('goed → ingelogd met cookie', async () => {
    mail.gebruikMaillink.mockResolvedValue({ staat: 'ok', token: 'sessie', verlooptOp: new Date('2027-01-01T00:00:00Z') })
    const r = await nieuwRoute(req('/api/pt/joey/nieuw-wachtwoord', { token, wachtwoord: 'Zomer2027rennen' }), ctx('joey'))
    expect(r.status).toBe(200)
    expect(r.headers.get('set-cookie')).toContain(`${sessieCookieNaam('joey')}=sessie`)
  })
  it('verlopen of gebruikte link → 410; zwak wachtwoord → 400 zonder de link op te maken', async () => {
    mail.gebruikMaillink.mockResolvedValue({ staat: 'link_ongeldig' })
    expect((await nieuwRoute(req('/api/pt/joey/nieuw-wachtwoord', { token, wachtwoord: 'Zomer2027rennen' }), ctx('joey'))).status).toBe(410)
    mail.gebruikMaillink.mockClear()
    expect((await nieuwRoute(req('/api/pt/joey/nieuw-wachtwoord', { token, wachtwoord: 'kort1' }), ctx('joey'))).status).toBe(400)
    expect((await nieuwRoute(req('/api/pt/joey/nieuw-wachtwoord', { token: 'kort', wachtwoord: 'Zomer2027rennen' }), ctx('joey'))).status).toBe(410)
    expect(mail.gebruikMaillink).not.toHaveBeenCalled()
  })
})

describe('eerste keer zelf een account maken', () => {
  it('goed → ingelogd, en Kane krijgt een melding met naam en adres (zonder wachtwoord)', async () => {
    links.maakEersteAccount.mockResolvedValue({ staat: 'ok', token: 'sessie', verlooptOp: new Date('2027-01-01T00:00:00Z') })
    const r = await eersteRoute(req('/api/pt/joey/eerste-keer', { email: 'Joey@Voorbeeld.nl', wachtwoord: 'Zomer2027rennen' }), ctx('joey'))
    expect(r.status).toBe(200)
    expect(r.headers.get('set-cookie')).toContain(`${sessieCookieNaam('joey')}=sessie`)
    expect(links.maakEersteAccount.mock.calls[0][2]).toBe('joey@voorbeeld.nl')
    const melding = mail.verstuur.mock.calls[0][0] as { subject: string; text: string }
    expect(melding.subject).toContain('Joey')
    expect(melding.text).toContain('joey@voorbeeld.nl')
    expect(melding.text).not.toContain('Zomer2027rennen')
  })
  it('bestaat al → 409 zonder melding; zwak of geen adres → 400; vreemde site → 403', async () => {
    links.maakEersteAccount.mockResolvedValue({ staat: 'al_gekozen' })
    expect((await eersteRoute(req('/api/pt/joey/eerste-keer', { email: 'a@voorbeeld.nl', wachtwoord: 'Zomer2027rennen' }), ctx('joey'))).status).toBe(409)
    expect(mail.verstuur).not.toHaveBeenCalled()
    links.maakEersteAccount.mockClear()
    expect((await eersteRoute(req('/api/pt/joey/eerste-keer', { email: 'a@voorbeeld.nl', wachtwoord: 'kort1' }), ctx('joey'))).status).toBe(400)
    expect((await eersteRoute(req('/api/pt/joey/eerste-keer', { email: 'geen', wachtwoord: 'Zomer2027rennen' }), ctx('joey'))).status).toBe(400)
    expect((await eersteRoute(req('/api/pt/joey/eerste-keer', { email: 'a@voorbeeld.nl', wachtwoord: 'Zomer2027rennen' }, { 'sec-fetch-site': 'cross-site' }), ctx('joey'))).status).toBe(403)
    expect(links.maakEersteAccount).not.toHaveBeenCalled()
  })
})

describe('eigen e-mailadres invullen', () => {
  it('ingelogd en nog leeg → opgeslagen in kleine letters', async () => {
    const r = await emailRoute(req('/api/pt/joey/email', { email: ' Joey@Voorbeeld.nl ' }), ctx('joey'))
    expect(r.status).toBe(200)
    expect(mail.update).toHaveBeenCalledWith({ email: 'joey@voorbeeld.nl' })
  })
  it('er staat al een adres → 409; ongeldig → 400; uitgelogd → 401', async () => {
    links.vindLink.mockResolvedValue({ ...JOEY, email: 'oud@voorbeeld.nl' })
    expect((await emailRoute(req('/api/pt/joey/email', { email: 'nieuw@voorbeeld.nl' }), ctx('joey'))).status).toBe(409)
    links.vindLink.mockResolvedValue(JOEY)
    expect((await emailRoute(req('/api/pt/joey/email', { email: 'geen-adres' }), ctx('joey'))).status).toBe(400)
    links.sessieGeldig.mockResolvedValue(false)
    expect((await emailRoute(req('/api/pt/joey/email', { email: 'nieuw@voorbeeld.nl' }), ctx('joey'))).status).toBe(401)
    expect(mail.update).not.toHaveBeenCalled()
  })
})

describe('inloggen met wachtwoord', () => {
  it('goed → httpOnly-cookie op naam van deze link, pad /', async () => {
    const verlooptOp = new Date('2027-01-01T00:00:00Z')
    links.logIn.mockResolvedValue({ staat: 'ok', token: 'geheim-token', verlooptOp })
    const r = await inloggenRoute(req('/api/pt/joey/inloggen', { wachtwoord: 'Zomer2027rennen' }), ctx('joey'))
    expect(r.status).toBe(200)
    const cookie = (r as NextResponse).cookies.get(sessieCookieNaam('joey'))
    expect(cookie).toMatchObject({ value: 'geheim-token', httpOnly: true, sameSite: 'lax', path: '/' })
  })
  it('fout, geblokkeerd, dicht, niet goedgekeurd, beheerderslink: geen cookie en de juiste status', async () => {
    const gevallen: [unknown, number][] = [
      [{ staat: 'fout', over: 3 }, 401],
      [{ staat: 'geblokkeerd', totOp: '2026-10-13T10:00:00Z' }, 429],
      [{ staat: 'gesloten' }, 429],
      [{ staat: 'niet_actief' }, 403],
      [{ staat: 'geen_pincode' }, 403],
    ]
    for (const [uitkomst, status] of gevallen) {
      links.logIn.mockResolvedValue(uitkomst)
      const r = await inloggenRoute(req('/api/pt/joey/inloggen', { wachtwoord: 'Zomer2027rennen' }), ctx('joey'))
      expect(r.status).toBe(status)
      expect((r as NextResponse).cookies.get(sessieCookieNaam('joey'))).toBeUndefined()
    }
  })
})

describe('overstap en wijzigen', () => {
  it('oude pincode klopt → kies_wachtwoord, nog geen cookie', async () => {
    links.logIn.mockResolvedValue({ staat: 'kies_wachtwoord' })
    const r = await inloggenRoute(req('/api/pt/joey/inloggen', { wachtwoord: '482915' }), ctx('joey'))
    expect(r.status).toBe(200)
    expect(await json(r)).toEqual({ staat: 'kies_wachtwoord' })
    expect((r as NextResponse).cookies.get(sessieCookieNaam('joey'))).toBeUndefined()
  })
  it('wijzigen: goed → cookie; zwak, gelijk of leeg → 400 zonder de database', async () => {
    links.wijzigWachtwoord.mockResolvedValue({ staat: 'ok', token: 'nieuw-token', verlooptOp: new Date('2027-01-01T00:00:00Z') })
    const r = await wachtwoordRoute(req('/api/pt/joey/wachtwoord', { oud: '482915', nieuw: 'Zomer2027rennen' }), ctx('joey'))
    expect(r.status).toBe(200)
    expect((r as NextResponse).cookies.get(sessieCookieNaam('joey'))).toMatchObject({ value: 'nieuw-token', httpOnly: true })
    links.wijzigWachtwoord.mockClear()
    for (const body of [{ oud: '482915', nieuw: 'kort1' }, { oud: 'Zomer2027rennen', nieuw: 'Zomer2027rennen' }, { nieuw: 'Zomer2027rennen' }]) {
      expect((await wachtwoordRoute(req('/api/pt/joey/wachtwoord', body), ctx('joey'))).status).toBe(400)
    }
    expect(links.wijzigWachtwoord).not.toHaveBeenCalled()
  })
  it('overstap in een scherm: e-mailadres gaat mee, maar pas na een goed wachtwoord', async () => {
    links.wijzigWachtwoord.mockResolvedValue({ staat: 'ok', token: 'nieuw-token', verlooptOp: new Date('2027-01-01T00:00:00Z') })
    const r = await wachtwoordRoute(req('/api/pt/joey/wachtwoord', { oud: '482915', nieuw: 'Zomer2027rennen', email: ' Joey@Voorbeeld.nl ' }), ctx('joey'))
    expect(r.status).toBe(200)
    expect(mail.update).toHaveBeenCalledWith({ email: 'joey@voorbeeld.nl' })
    mail.update.mockClear()
    links.wijzigWachtwoord.mockResolvedValue({ staat: 'fout', over: 4 })
    expect((await wachtwoordRoute(req('/api/pt/joey/wachtwoord', { oud: '000000', nieuw: 'Zomer2027rennen', email: 'joey@voorbeeld.nl' }), ctx('joey'))).status).toBe(401)
    expect(mail.update).not.toHaveBeenCalled()
  })
  it('overstap: ongeldig adres → 400 zonder iets te wijzigen; staat er al een adres, dan blijft dat', async () => {
    expect((await wachtwoordRoute(req('/api/pt/joey/wachtwoord', { oud: '482915', nieuw: 'Zomer2027rennen', email: 'geen-adres' }), ctx('joey'))).status).toBe(400)
    expect(links.wijzigWachtwoord).not.toHaveBeenCalled()
    links.vindLink.mockResolvedValue({ ...JOEY, email: 'oud@voorbeeld.nl' })
    links.wijzigWachtwoord.mockResolvedValue({ staat: 'ok', token: 't', verlooptOp: new Date('2027-01-01T00:00:00Z') })
    expect((await wachtwoordRoute(req('/api/pt/joey/wachtwoord', { oud: '482915', nieuw: 'Zomer2027rennen', email: 'nieuw@voorbeeld.nl' }), ctx('joey'))).status).toBe(200)
    expect(mail.update).not.toHaveBeenCalled()
  })
  it('wijzigen met fout huidig wachtwoord → 401, geen cookie', async () => {
    links.wijzigWachtwoord.mockResolvedValue({ staat: 'fout', over: 4 })
    const r = await wachtwoordRoute(req('/api/pt/joey/wachtwoord', { oud: 'Fout12345678', nieuw: 'Zomer2027rennen' }), ctx('joey'))
    expect(r.status).toBe(401)
    expect((r as NextResponse).cookies.get(sessieCookieNaam('joey'))).toBeUndefined()
  })
  it('vreemde site → 403', async () => {
    const r = await wachtwoordRoute(req('/api/pt/joey/wachtwoord', { oud: '482915', nieuw: 'Zomer2027rennen' }, { 'sec-fetch-site': 'cross-site' }), ctx('joey'))
    expect(r.status).toBe(403)
  })
})

describe('beheerder via hoofdaccount', () => {
  it('zonder founder-login: geen sessie (de gate beslist)', async () => {
    admin.vereisLifeosToegang.mockResolvedValue(NextResponse.json({ fout: 'Niet ingelogd.' }, { status: 401 }))
    const r = await beheerSessieRoute(req('/api/lifeos/pt-app/sessie', {}))
    expect(r.status).toBe(401)
    expect(links.startBeheerSessie).not.toHaveBeenCalled()
  })
  it('founder: sessie op de beheerderslink, cookie gezet, code terug', async () => {
    admin.vereisLifeosToegang.mockResolvedValue({ admin: {}, userId: 'u', email: 'kane@x' })
    links.startBeheerSessie.mockResolvedValue({ code: 'kane', token: 'beheer-token', verlooptOp: new Date('2026-10-13T22:00:00Z') })
    const r = await beheerSessieRoute(req('/api/lifeos/pt-app/sessie', {}))
    expect(await json(r)).toEqual({ code: 'kane' })
    expect((r as NextResponse).cookies.get(sessieCookieNaam('kane'))).toMatchObject({ value: 'beheer-token', httpOnly: true })
  })
  it('vanaf een vreemde site: geweigerd vóór de founder-check', async () => {
    const r = await beheerSessieRoute(req('/api/lifeos/pt-app/sessie', {}, { 'sec-fetch-site': 'cross-site' }))
    expect(r.status).toBe(403)
    expect(admin.vereisLifeosToegang).not.toHaveBeenCalled()
  })
})
