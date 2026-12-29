// POST /api/pt/[code]/maillink — een link mailen om een wachtwoord te kiezen
// (eerste keer) of een nieuw te kiezen (vergeten). Zonder sessie.
// Altijd hetzelfde antwoord { staat: 'ok' }, of er nu een e-mailadres staat of
// niet; het versturen gebeurt na het antwoord (after), zodat ook de tijd niets verraadt.
// Afzender: PT_MAIL_VAN op een in Resend geverifieerd domein, plus RESEND_API_KEY.

import { NextResponse, after, type NextRequest } from 'next/server'
import { Resend } from 'resend'
import { maakMaillink } from '@/lib/lifeos/leads/maillink'
import { bouwAccountMelding, bouwMaillinkMail, leesEmail, maillinkUrl, resendReden } from '@/lib/lifeos/leads/maillink-regels'
import { zetEigenEmail } from '@/lib/lifeos/leads/links'
import { ontvanger } from '@/lib/lifeos/pt-coaching/verslag-mail'
import { GEEN_CACHE, eisZelfdeOorsprong, foutAntwoord, ipVan, linkVoor } from '@/lib/lifeos/leads/toegang'
import { ptUrl } from '@/lib/fit-factory/domein'
import { isRateLimited } from '@/lib/utils/rate-limit'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const IP_MAX = 10
const IP_VENSTER_MS = 15 * 60_000

interface Context {
  params: Promise<{ code: string }>
}

export async function POST(req: NextRequest, ctx: Context) {
  const vreemd = eisZelfdeOorsprong(req)
  if (vreemd) return vreemd
  if (isRateLimited(`pt-maillink:${ipVan(req)}`, IP_MAX, IP_VENSTER_MS)) {
    return foutAntwoord('Te veel aanvragen vanaf dit netwerk. Probeer het over een kwartier opnieuw.', 429)
  }
  const afzender = process.env.PT_MAIL_VAN?.trim()
  const sleutel = process.env.RESEND_API_KEY
  if (!afzender || !sleutel) return foutAntwoord('Mailen staat nog niet aan. Laat het Kane weten.', 503)
  const { code } = await ctx.params
  const r = await linkVoor(code)
  if (r instanceof NextResponse) return r
  if (r.link.rol === 'beheerder') return foutAntwoord('Deze pagina heeft geen wachtwoord. Log in met je hoofdaccount.', 403)

  const { admin } = r
  let link = r.link
  // Nog geen e-mailadres (besluit Kane 29-12-2026): de persoon vult het hier zelf in.
  // Alleen als het leeg is; Kane krijgt meteen een melding met naam en adres, net als
  // bij de eerste keer (src/app/api/pt/[code]/eerste-keer). Wijzigen doet Kane.
  const body: unknown = await req.json().catch(() => null)
  const ruw = typeof body === 'object' && body !== null ? (body as { email?: unknown }).email : undefined
  let gezet: string | null = null
  if (ruw !== undefined && ruw !== null && ruw !== '') {
    const email = leesEmail(ruw)
    if (!email) return foutAntwoord('Dit is geen geldig e-mailadres.', 400)
    if (!link.email) {
      const uit = await zetEigenEmail(admin, link, email)
      if (uit === 'db') return foutAntwoord('Opslaan mislukt. Probeer het opnieuw.', 502)
      if (uit === 'ok') {
        link = { ...link, email }
        gezet = email
      }
    }
  }
  after(async () => {
    if (gezet) {
      const m = bouwAccountMelding(link.naam, link.rol, gezet, ptUrl(`/${link.code}`), 'vergeten')
      const { error } = await new Resend(sleutel).emails.send({ from: afzender, to: ontvanger(), subject: m.onderwerp, text: m.tekst, html: m.html })
      if (error) console.error('[pt-maillink] melding aan Kane mislukt', resendReden(error))
    }
    const uit = await maakMaillink(admin, link, new Date())
    if (uit.staat === 'db') console.error('[pt-maillink] link opslaan mislukt')
    if (uit.staat !== 'mail') return
    const mail = bouwMaillinkMail(link.naam, maillinkUrl(ptUrl(`/${link.code}`), uit.token), uit.eerste)
    const { error } = await new Resend(sleutel).emails.send({ from: afzender, to: uit.email, subject: mail.onderwerp, text: mail.tekst, html: mail.html })
    if (error) console.error('[pt-maillink] versturen mislukt', resendReden(error))
  })
  return NextResponse.json({ staat: 'ok' }, { headers: GEEN_CACHE })
}
