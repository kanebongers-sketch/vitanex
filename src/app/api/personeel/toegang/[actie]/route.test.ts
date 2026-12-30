import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { NextRequest } from 'next/server'

// De inlog-API: dicht zolang de app niet live is, en een antwoord dat nooit
// verraadt of een e-mailadres bestaat.

const accounts = vi.hoisted(() => ({ logIn: vi.fn(), vergeten: vi.fn(), linkVoor: vi.fn(), kiesWachtwoord: vi.fn(), stopSessie: vi.fn() }))
const later = vi.hoisted(() => [] as (() => unknown)[])
vi.mock('@/lib/personeel/accounts', () => accounts)
vi.mock('@/lib/personeel/inlog-mail', () => ({ mailKlaar: () => true, stuurInlogMail: vi.fn(async () => true) }))
vi.mock('@/lib/lifeos/admin', () => ({ lifeosUserId: () => 'u', createLifeosAdminClient: () => ({}) }))
vi.mock('next/server', async (echt) => ({ ...(await echt<typeof import('next/server')>()), after: (f: () => unknown) => { later.push(f) } }))

let ip = 0
async function post(actie: string, body: unknown, koppen: Record<string, string> = {}) {
  const { POST } = await import('./route')
  const req = new NextRequest(`https://fitfactorypt.nl/api/personeel/toegang/${actie}`, {
    method: 'POST',
    headers: { host: 'fitfactorypt.nl', origin: 'https://fitfactorypt.nl', 'content-type': 'application/json', 'x-forwarded-for': `10.0.0.${++ip}`, ...koppen },
    body: typeof body === 'string' ? body : JSON.stringify(body),
  })
  return POST(req, { params: Promise.resolve({ actie }) })
}

beforeEach(() => {
  vi.resetModules()
  vi.stubEnv('NEXT_PUBLIC_PERSONEEL_LIVE', '1')
  later.length = 0
  for (const f of Object.values(accounts)) f.mockReset()
})
afterEach(() => vi.unstubAllEnvs())

describe('inlog-API', () => {
  it('bestaat niet zolang de app niet live is', async () => {
    vi.stubEnv('NEXT_PUBLIC_PERSONEEL_LIVE', '')
    for (const a of ['inloggen', 'uitloggen', 'vergeten', 'link', 'wachtwoord']) expect((await post(a, {})).status).toBe(404)
  })
  it('zet bij inloggen een cookie die scripts niet kunnen lezen', async () => {
    accounts.logIn.mockResolvedValue({ staat: 'ok', sessie: { token: 'T'.repeat(40), maxAgeSec: 60 } })
    const r = await post('inloggen', { naam: 'budel', wachtwoord: 'x' })
    expect(r.status).toBe(200)
    expect(r.headers.get('set-cookie')).toMatch(/HttpOnly/i)
    expect(r.headers.get('set-cookie')).toMatch(/SameSite=lax/i)
    expect(await r.text()).not.toContain('TTTT')
  })
  it('geeft bij een fout een 401 zonder cookie', async () => {
    accounts.logIn.mockResolvedValue({ staat: 'fout' })
    const r = await post('inloggen', { naam: 'x@y.nl', wachtwoord: 'x' })
    expect(r.status).toBe(401)
    expect(r.headers.get('set-cookie')).toBeNull()
  })
  it('weigert een verzoek vanaf een andere site', async () => {
    expect((await post('inloggen', { naam: 'x', wachtwoord: 'x' }, { origin: 'https://kwaad.nl' })).status).toBe(403)
    expect(accounts.logIn).not.toHaveBeenCalled()
  })
  it('vergeten geeft altijd hetzelfde antwoord en zoekt pas daarna', async () => {
    accounts.vergeten.mockResolvedValue(null)
    const a = await post('vergeten', { naam: 'bestaat@y.nl' })
    const b = await post('vergeten', { naam: 'niet@y.nl' })
    expect([a.status, await a.text()]).toEqual([b.status, await b.text()])
    expect(accounts.vergeten).not.toHaveBeenCalled()
    expect(later).toHaveLength(2)
  })
  it('weigert een zwak wachtwoord, een kapotte link en te grote of ongeldige invoer', async () => {
    accounts.linkVoor.mockResolvedValue({ accountId: 'a', soort: 'medewerker', naam: 'Test', inlognaam: 't@y.nl' })
    expect((await post('wachtwoord', { token: 'a'.repeat(40), wachtwoord: 'abc' })).status).toBe(400)
    expect(accounts.kiesWachtwoord).not.toHaveBeenCalled()
    expect((await post('link', { token: '../x' })).status).toBe(400)
    expect((await post('inloggen', '{kapot')).status).toBe(400)
    expect((await post('inloggen', { naam: 'x'.repeat(70_000), wachtwoord: 'x' })).status).toBe(400)
  })
  it('een verzonnen X-Forwarded-For omzeilt de rem niet', async () => {
    accounts.logIn.mockResolvedValue({ staat: 'fout' })
    let laatste = 0
    for (let i = 0; i < 41; i++) laatste = (await post('inloggen', { naam: 'x@y.nl', wachtwoord: 'x' }, { 'cf-connecting-ip': '10.8.8.8' })).status
    expect(laatste).toBe(429)
  })
  it('vergeten: na drie keer per naam gaat er niets meer uit, met hetzelfde antwoord', async () => {
    for (let i = 0; i < 6; i++) expect((await post('vergeten', { naam: ' Vaak@Y.nl ' })).status).toBe(200)
    expect(later).toHaveLength(3)
  })
  it('remt na veertig pogingen vanaf hetzelfde adres', async () => {
    accounts.logIn.mockResolvedValue({ staat: 'fout' })
    const vast = { 'x-forwarded-for': '10.9.9.9' }
    let laatste = 0
    for (let i = 0; i < 41; i++) laatste = (await post('inloggen', { naam: 'x@y.nl', wachtwoord: 'x' }, vast)).status
    expect(laatste).toBe(429)
  })
})
