import { NextResponse, type NextRequest } from 'next/server'
import { eisZelfdeOorsprong, foutAntwoord } from '@/lib/lifeos/leads/toegang'
import { createLifeosAdminClient, lifeosUserId } from '@/lib/lifeos/admin'
import { testToegang } from '@/lib/personeel/toegang'
import { voerUit } from '@/lib/personeel/acties'
import { testSessie } from '@/lib/personeel/club-keuze'
import { leesLaag } from '@/lib/personeel/lagen'
import { LAAG_KOP } from '@/lib/personeel/paden'

// POST /api/personeel/<onderdeel> met { actie, ... }: elke wijziging in de
// personeelsapp (src/lib/personeel/acties.ts). Tot de livegang alleen Kane
// (testomgeving); iedereen anders krijgt een 404.

const GEEN_CACHE = { 'Cache-Control': 'no-store' }

interface Context {
  params: Promise<{ onderdeel: string }>
}

export async function POST(req: NextRequest, ctx: Context) {
  const kane = await testToegang()
  if (!kane) return foutAntwoord('Niet gevonden.', 404)
  const vreemd = eisZelfdeOorsprong(req)
  if (vreemd) return vreemd
  const body: unknown = await req.json().catch(() => null)
  const { onderdeel } = await ctx.params
  // "Bekijk als" geldt ook bij opslaan: Kane krijgt dan precies de rechten van die laag.
  const sessie = testSessie(leesLaag(req.headers.get(LAAG_KOP)))
  const uit = await voerUit({ admin: createLifeosAdminClient(), userId: lifeosUserId(), sessie, door: kane.naam }, onderdeel, body)
  if (!uit) return foutAntwoord('Niet gevonden.', 404)
  return uit.ok ? NextResponse.json(uit.waarde, { headers: GEEN_CACHE }) : foutAntwoord(uit.fout, 400)
}
