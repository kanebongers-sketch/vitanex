import { NextResponse, type NextRequest } from 'next/server'
import { eisZelfdeOorsprong, foutAntwoord } from '@/lib/lifeos/leads/toegang'
import { createLifeosAdminClient, lifeosUserId } from '@/lib/lifeos/admin'
import { isRateLimited } from '@/lib/utils/rate-limit'
import { voerUit } from '@/lib/personeel/acties'
import { leesBody } from '@/lib/personeel/verzoek'
import { LIVE } from '@/lib/personeel/paden'
import { huidigeToegang } from '@/lib/personeel/toegang'

// POST /api/personeel/<onderdeel> met { actie, ... }: elke wijziging in de
// personeelsapp (src/lib/personeel/acties.ts). Wie het is komt altijd uit de
// sessie, nooit uit het verzoek; wat die mag beslist `poort.ts`.

const GEEN_CACHE = { 'Cache-Control': 'no-store' }
/** Ruim voor wie de hele takenlijst afvinkt, krap voor een script. */
const MAX_PER_MINUUT = 120

interface Context {
  params: Promise<{ onderdeel: string }>
}

export async function POST(req: NextRequest, ctx: Context) {
  const vreemd = eisZelfdeOorsprong(req)
  if (vreemd) return vreemd
  const t = await huidigeToegang()
  if (!t) return LIVE ? foutAntwoord('Je bent uitgelogd. Log opnieuw in.', 401) : foutAntwoord('Niet gevonden.', 404)
  if (isRateLimited(`pa:${t.sessie.id ?? t.naam}`, MAX_PER_MINUUT, 60_000)) return foutAntwoord('Even rustig aan. Probeer het over een minuut opnieuw.', 429)
  const body = await leesBody(req)
  if (body === null) return foutAntwoord('Ongeldig verzoek.', 400)
  const { onderdeel } = await ctx.params
  const uit = await voerUit({ admin: createLifeosAdminClient(), userId: lifeosUserId(), sessie: t.sessie, door: t.naam }, onderdeel, body)
  if (!uit) return foutAntwoord('Niet gevonden, of je mag dit niet wijzigen.', 404)
  return uit.ok ? NextResponse.json(uit.waarde, { headers: GEEN_CACHE }) : foutAntwoord(uit.fout, 400)
}
