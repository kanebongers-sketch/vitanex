// POST /api/pt/[code]/pin — de PT'er kiest een wachtwoord (de padnaam is historisch).
// Dat werkt pas als Kane het in de app goedkeurt; tot dan "wacht". Een gekozen
// wachtwoord kan hier niet overschreven worden: wijzigen gaat via /wachtwoord met
// het oude, vergeten via een reset door Kane in de app.
// Antwoord: { staat: 'wacht', controle } — de controlecode die Kane bij het goedkeuren navraagt.

import { NextResponse, type NextRequest } from 'next/server'
import { wachtwoordProbleem } from '@/lib/lifeos/leads/leads'
import { kiesPin } from '@/lib/lifeos/leads/links'
import { GEEN_CACHE, eisZelfdeOorsprong, foutAntwoord, ipVan, leesGeheim, linkVoor } from '@/lib/lifeos/leads/toegang'
import { isRateLimited } from '@/lib/utils/rate-limit'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

/** Een wachtwoord kiezen gebeurt een keer; meer dan dit per IP is geen mens. */
const IP_MAX = 10
const IP_VENSTER_MS = 15 * 60_000

interface Context {
  params: Promise<{ code: string }>
}

export async function POST(req: NextRequest, ctx: Context) {
  const vreemd = eisZelfdeOorsprong(req)
  if (vreemd) return vreemd
  if (isRateLimited(`pt-pin:${ipVan(req)}`, IP_MAX, IP_VENSTER_MS)) {
    return foutAntwoord('Te veel pogingen vanaf dit netwerk. Probeer het over een kwartier opnieuw.', 429)
  }
  const { code } = await ctx.params
  const r = await linkVoor(code)
  if (r instanceof NextResponse) return r
  const wachtwoord = leesGeheim(await req.json().catch(() => null))
  if (!wachtwoord) return foutAntwoord('Kies een wachtwoord.', 400)
  const probleem = wachtwoordProbleem(wachtwoord, r.link.naam)
  if (probleem) return foutAntwoord(probleem, 400)

  const uit = await kiesPin(r.admin, r.link, wachtwoord, new Date())
  if (uit.staat === 'db') return foutAntwoord('Opslaan mislukt. Probeer het opnieuw.', 502)
  if (uit.staat === 'geen_pincode') return foutAntwoord('Deze pagina heeft geen wachtwoord. Log in met je hoofdaccount.', 403)
  if (uit.staat === 'al_gekozen') return foutAntwoord('Voor deze pagina is al een wachtwoord gekozen. Vraag Kane om het te resetten als dat niet klopt.', 409)
  // De controlecode gaat alleen naar wie het wachtwoord net koos, nooit bij een later bezoek.
  return NextResponse.json({ staat: 'wacht', controle: uit.controle }, { headers: GEEN_CACHE })
}
