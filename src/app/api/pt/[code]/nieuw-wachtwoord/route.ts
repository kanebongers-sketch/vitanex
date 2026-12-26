// POST /api/pt/[code]/nieuw-wachtwoord — met de maillink een wachtwoord kiezen:
// { token, wachtwoord }. Een link werkt een uur en een keer. Daarna is elk ander
// toestel uitgelogd en dit toestel ingelogd (ook een dichtgelopen inlog gaat weer open).

import { NextResponse, type NextRequest } from 'next/server'
import { wachtwoordProbleem } from '@/lib/lifeos/leads/leads'
import { gebruikMaillink } from '@/lib/lifeos/leads/maillink'
import { inlogAntwoord } from '@/lib/lifeos/leads/inlog-antwoord'
import { eisZelfdeOorsprong, foutAntwoord, ipVan, leesGeheim, linkVoor } from '@/lib/lifeos/leads/toegang'
import { isRateLimited } from '@/lib/utils/rate-limit'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const IP_MAX = 20
const IP_VENSTER_MS = 15 * 60_000
const TOKEN = /^[A-Za-z0-9_-]{20,100}$/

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
  const token = typeof body === 'object' && body !== null ? (body as { token?: unknown }).token : null
  if (typeof token !== 'string' || !TOKEN.test(token)) return inlogAntwoord(r.link.code, { staat: 'link_ongeldig' })
  const wachtwoord = leesGeheim(body)
  if (!wachtwoord) return foutAntwoord('Kies een wachtwoord.', 400)
  const probleem = wachtwoordProbleem(wachtwoord, r.link.naam)
  if (probleem) return foutAntwoord(probleem, 400)
  return inlogAntwoord(r.link.code, await gebruikMaillink(r.admin, r.link, token, wachtwoord, new Date()))
}
