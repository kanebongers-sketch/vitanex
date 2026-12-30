import { NextResponse, after, type NextRequest } from 'next/server'
import { eisZelfdeOorsprong, foutAntwoord, leesGeheim } from '@/lib/lifeos/leads/toegang'
import { createLifeosAdminClient, lifeosUserId } from '@/lib/lifeos/admin'
import { wachtwoordProbleem } from '@/lib/lifeos/leads/leads'
import { isRateLimited } from '@/lib/utils/rate-limit'
import { kiesWachtwoord, linkVoor, logIn, stopSessie, vergeten, type NieuweSessie } from '@/lib/personeel/accounts'
import { SESSIE_COOKIE } from '@/lib/personeel/cookies'
import { mailKlaar, stuurInlogMail } from '@/lib/personeel/inlog-mail'
import { MAX_LINKS_PER_UUR } from '@/lib/personeel/inlog-regels'
import { alsObject } from '@/lib/personeel/invoer'
import { LIVE } from '@/lib/personeel/paden'
import { leesBody, netwerkVan } from '@/lib/personeel/verzoek'

// POST /api/personeel/toegang/<inloggen|uitloggen|vergeten|link|wachtwoord>.
// Werkt alleen als de app live staat; daarvoor een 404. Een antwoord verraadt
// nooit of een e-mailadres een account heeft.

const GEEN_CACHE = { 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer' }
const VENSTER_MS = 15 * 60_000
const IP_MAX = 40
/** Een inlogantwoord komt nooit sneller: anders verraadt de tijd of een account bestaat. */
const MINSTENS_MS = process.env.NODE_ENV === 'test' ? 0 : 500
const MISLUKT = 'Er ging iets mis. Probeer het opnieuw.'
const VERLOPEN = 'Deze link werkt niet meer. Vraag een nieuwe aan.'

const klaar = (w: Record<string, unknown> = {}) => NextResponse.json({ ok: true, ...w }, { headers: GEEN_CACHE })

function metSessie(s: NieuweSessie): NextResponse {
  const r = klaar()
  r.cookies.set(SESSIE_COOKIE, s.token, { httpOnly: true, secure: process.env.NODE_ENV === 'production', sameSite: 'lax', path: '/', maxAge: s.maxAgeSec })
  return r
}

function leesToken(v: unknown): string | null {
  return typeof v === 'string' && /^[A-Za-z0-9_-]{20,100}$/.test(v) ? v : null
}

export async function POST(req: NextRequest, ctx: { params: Promise<{ actie: string }> }) {
  if (!LIVE) return foutAntwoord('Niet gevonden.', 404)
  const vreemd = eisZelfdeOorsprong(req)
  if (vreemd) return vreemd
  const { actie } = await ctx.params
  const admin = createLifeosAdminClient()
  const userId = lifeosUserId()

  if (actie === 'uitloggen') {
    const token = req.cookies.get(SESSIE_COOKIE)?.value
    if (token) await stopSessie(admin, token)
    const r = klaar()
    r.cookies.set(SESSIE_COOKIE, '', { httpOnly: true, secure: process.env.NODE_ENV === 'production', sameSite: 'lax', path: '/', maxAge: 0 })
    return r
  }

  const netwerk = netwerkVan(req)
  if (isRateLimited(`pa-toegang:${netwerk}`, IP_MAX, VENSTER_MS)) return foutAntwoord('Te veel pogingen vanaf dit netwerk. Probeer het over een kwartier opnieuw.', 429)
  const b = alsObject(await leesBody(req))
  if (!b) return foutAntwoord('Ongeldig verzoek.', 400)
  const nu = new Date()

  if (actie === 'inloggen') {
    const wachtwoord = leesGeheim(b)
    if (!wachtwoord) return foutAntwoord('Vul je e-mailadres en wachtwoord in.', 400)
    const [uit] = await Promise.all([logIn(admin, userId, b.naam, wachtwoord, nu, netwerk), new Promise((klaarMet) => setTimeout(klaarMet, MINSTENS_MS))])
    if (uit.staat === 'ok') return metSessie(uit.sessie)
    return uit.staat === 'db' ? foutAntwoord(MISLUKT, 502) : foutAntwoord('Inloggen lukt niet. Controleer je gegevens. Na vijf keer mis wacht je een kwartier.', 401)
  }

  if (actie === 'vergeten') {
    if (!mailKlaar()) return foutAntwoord('Mailen staat nog niet aan. Vraag je clubmanager om een nieuwe link.', 503)
    // Ook per naam geremd: meteen geteld, zodat tegelijk vragen niets extra oplevert.
    const naam = typeof b.naam === 'string' ? b.naam.trim().toLowerCase().slice(0, 120) : ''
    if (isRateLimited(`pa-vergeten:${naam}`, MAX_LINKS_PER_UUR, 60 * 60_000)) return klaar()
    // Na het antwoord, zodat ook de tijd niets verraadt.
    after(async () => {
      const m = await vergeten(admin, userId, b.naam, nu)
      if (m) await stuurInlogMail(m.email, m.naam, m.token, 'vergeten')
    })
    return klaar()
  }

  const token = leesToken(b.token)
  if (!token || (actie !== 'link' && actie !== 'wachtwoord')) return foutAntwoord(token ? 'Niet gevonden.' : VERLOPEN, token ? 404 : 400)
  const link = await linkVoor(admin, userId, token, nu)
  if (!link) return foutAntwoord(VERLOPEN, 400)
  if (actie === 'link') return klaar({ naam: link.naam, inlognaam: link.inlognaam })

  const wachtwoord = leesGeheim(b)
  const probleem = wachtwoord ? wachtwoordProbleem(wachtwoord, link.naam) : 'Vul een wachtwoord in.'
  if (!wachtwoord || probleem) return foutAntwoord(probleem ?? MISLUKT, 400)
  const uit = await kiesWachtwoord(admin, link, token, wachtwoord, nu)
  if (uit === 'verlopen') return foutAntwoord(VERLOPEN, 400)
  return uit === 'db' ? foutAntwoord(MISLUKT, 502) : metSessie(uit)
}
