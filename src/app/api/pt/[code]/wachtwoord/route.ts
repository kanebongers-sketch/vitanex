// POST /api/pt/[code]/wachtwoord — wachtwoord wijzigen: { oud, nieuw, email? }.
// Bij de overstap van pincode naar wachtwoord vult wie nog geen e-mailadres heeft
// dat op hetzelfde scherm in (email); alleen als er nog geen staat. Het oude
// wachtwoord (of nog de oude pincode) is het bewijs, met dezelfde rem als inloggen.
// Daarna zijn alle andere toestellen uitgelogd en blijft dit toestel ingelogd.
// Vergeten? Via de maillink (/maillink en /nieuw-wachtwoord).

import { NextResponse, type NextRequest } from 'next/server'
import { wachtwoordProbleem } from '@/lib/lifeos/leads/leads'
import { wijzigWachtwoord, zetEigenEmail } from '@/lib/lifeos/leads/links'
import { leesEmail } from '@/lib/lifeos/leads/maillink-regels'
import { inlogAntwoord } from '@/lib/lifeos/leads/inlog-antwoord'
import { eisZelfdeOorsprong, foutAntwoord, ipVan, leesGeheim, linkVoor } from '@/lib/lifeos/leads/toegang'
import { isRateLimited } from '@/lib/utils/rate-limit'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const IP_MAX = 20
const IP_VENSTER_MS = 15 * 60_000

interface Context {
  params: Promise<{ code: string }>
}

export async function POST(req: NextRequest, ctx: Context) {
  const vreemd = eisZelfdeOorsprong(req)
  if (vreemd) return vreemd
  if (isRateLimited(`pt-inloggen:${ipVan(req)}`, IP_MAX, IP_VENSTER_MS)) {
    return foutAntwoord('Te veel pogingen vanaf dit netwerk. Probeer het over een kwartier opnieuw.', 429)
  }
  const { code } = await ctx.params
  const r = await linkVoor(code)
  if (r instanceof NextResponse) return r
  const body: unknown = await req.json().catch(() => null)
  const oud = leesGeheim(body, 'oud')
  const nieuw = leesGeheim(body, 'nieuw')
  if (!oud) return foutAntwoord('Vul je huidige wachtwoord in.', 400)
  if (!nieuw) return foutAntwoord('Kies een nieuw wachtwoord.', 400)
  const probleem = wachtwoordProbleem(nieuw, r.link.naam)
  if (probleem) return foutAntwoord(probleem, 400)
  if (nieuw === oud) return foutAntwoord('Kies een ander wachtwoord dan je huidige.', 400)
  const ruweEmail = typeof body === 'object' && body !== null ? (body as { email?: unknown }).email : undefined
  const email = ruweEmail === undefined || r.link.email ? null : leesEmail(ruweEmail)
  if (ruweEmail !== undefined && !r.link.email && !email) return foutAntwoord('Dit is geen geldig e-mailadres.', 400)
  const uit = await wijzigWachtwoord(r.admin, r.link, oud, nieuw, new Date())
  // Het adres pas na een goed wachtwoord; mislukt het, dan vraagt de app het daarna nog.
  if (email && uit.staat === 'ok') await zetEigenEmail(r.admin, r.link, email)
  return inlogAntwoord(r.link.code, uit)
}
