// POST /api/pt/[code]/inloggen — wachtwoord invullen; goed → sessiecookie (httpOnly)
// voor dit toestel. Een oude pincode die klopt geeft { staat: 'kies_wachtwoord' }
// zonder cookie: de app vraagt dan meteen een wachtwoord (via /wachtwoord).
// Na 5 foute pogingen is de pagina een tijd dicht (elke keer langer); na 6
// blokkades helemaal, tot Kane het wachtwoord in de app reset. Daarnaast een rem
// per IP, zodat een aanvaller niet alle links tegelijk kan afgaan.

import { NextResponse, type NextRequest } from 'next/server'
import { logIn } from '@/lib/lifeos/leads/links'
import { inlogAntwoord } from '@/lib/lifeos/leads/inlog-antwoord'
import { eisZelfdeOorsprong, foutAntwoord, ipVan, leesGeheim, linkVoor } from '@/lib/lifeos/leads/toegang'
import { isRateLimited } from '@/lib/utils/rate-limit'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

/** Per IP: ruim boven wat een mens tikt, ver onder wat bruteforce nodig heeft. */
const IP_MAX = 20
const IP_VENSTER_MS = 15 * 60_000

interface Context {
  params: Promise<{ code: string }>
}

export async function POST(req: NextRequest, ctx: Context) {
  const vreemd = eisZelfdeOorsprong(req)
  if (vreemd) return vreemd
  if (isRateLimited(`pt-inloggen:${ipVan(req)}`, IP_MAX, IP_VENSTER_MS)) {
    return foutAntwoord('Te veel inlogpogingen vanaf dit netwerk. Probeer het over een kwartier opnieuw.', 429)
  }
  const { code } = await ctx.params
  const r = await linkVoor(code)
  if (r instanceof NextResponse) return r
  const wachtwoord = leesGeheim(await req.json().catch(() => null))
  if (!wachtwoord) return foutAntwoord('Vul je wachtwoord in.', 400)
  return inlogAntwoord(r.link.code, await logIn(r.admin, r.link, wachtwoord, new Date()))
}
