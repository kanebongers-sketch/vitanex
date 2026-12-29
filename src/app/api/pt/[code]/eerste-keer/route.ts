// POST /api/pt/[code]/eerste-keer — de eerste keer zelf een account maken:
// { email, wachtwoord } (besluit Kane 26-12-2026). Alleen als er nog geen
// wachtwoord en geen e-mailadres staat; wie als eerste komt, wint. Daarna is dit
// toestel ingelogd en krijgt Kane een melding met naam en adres, zodat hij een
// vreemde snel ziet. Staat er al een adres, dan gaat het via de maillink.

import { NextResponse, after, type NextRequest } from 'next/server'
import { Resend } from 'resend'
import { wachtwoordProbleem } from '@/lib/lifeos/leads/leads'
import { maakEersteAccount } from '@/lib/lifeos/leads/links'
import { inlogAntwoord } from '@/lib/lifeos/leads/inlog-antwoord'
import { bouwAccountMelding, leesEmail, resendReden } from '@/lib/lifeos/leads/maillink-regels'
import { eisZelfdeOorsprong, foutAntwoord, ipVan, leesGeheim, linkVoor } from '@/lib/lifeos/leads/toegang'
import { ontvanger } from '@/lib/lifeos/pt-coaching/verslag-mail'
import { ptUrl } from '@/lib/fit-factory/domein'
import { isRateLimited } from '@/lib/utils/rate-limit'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const IP_MAX = 10
const IP_VENSTER_MS = 15 * 60_000
/** Testadres van Resend levert alleen bij de accounteigenaar af: dat is precies Kane. */
const TERUGVAL_AFZENDER = 'MentaForce <onboarding@resend.dev>'

interface Context {
  params: Promise<{ code: string }>
}

export async function POST(req: NextRequest, ctx: Context) {
  const vreemd = eisZelfdeOorsprong(req)
  if (vreemd) return vreemd
  if (isRateLimited(`pt-eerste:${ipVan(req)}`, IP_MAX, IP_VENSTER_MS)) {
    return foutAntwoord('Te veel pogingen vanaf dit netwerk. Probeer het over een kwartier opnieuw.', 429)
  }
  const { code } = await ctx.params
  const r = await linkVoor(code)
  if (r instanceof NextResponse) return r
  const body: unknown = await req.json().catch(() => null)
  const email = leesEmail(typeof body === 'object' && body !== null ? (body as { email?: unknown }).email : null)
  if (!email) return foutAntwoord('Vul een geldig e-mailadres in.', 400)
  const wachtwoord = leesGeheim(body)
  if (!wachtwoord) return foutAntwoord('Kies een wachtwoord.', 400)
  const probleem = wachtwoordProbleem(wachtwoord, r.link.naam)
  if (probleem) return foutAntwoord(probleem, 400)

  const uit = await maakEersteAccount(r.admin, r.link, email, wachtwoord, new Date())
  if (uit.staat === 'al_gekozen') return foutAntwoord('Voor deze pagina bestaat al een account. Log in, of kies Wachtwoord vergeten.', 409)
  if (uit.staat === 'ok') {
    const { link } = r
    after(async () => {
      const sleutel = process.env.RESEND_API_KEY
      if (!sleutel) return console.warn('[pt-eerste-keer] geen mailer: melding aan Kane niet verstuurd')
      const m = bouwAccountMelding(link.naam, link.rol, email, ptUrl(`/${link.code}`))
      const { error } = await new Resend(sleutel).emails.send({
        from: process.env.PT_MAIL_VAN?.trim() || TERUGVAL_AFZENDER, to: ontvanger(), subject: m.onderwerp, text: m.tekst, html: m.html,
      })
      if (error) console.error('[pt-eerste-keer] melding versturen mislukt', resendReden(error))
    })
  }
  return inlogAntwoord(r.link.code, uit)
}
