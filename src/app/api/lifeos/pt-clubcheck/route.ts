// /api/lifeos/pt-clubcheck — club check beheren (alleen Kane, de founder-gate).
// POST   { club, datum, scores: { punt: 1..10 }, opmerkingen?, notitie? } → { id }
// PUT    { id, ...zelfde }  — een check aanpassen
// DELETE { id }             — een check verwijderen
// Lezen gebeurt server-side op /<naam>/clubcheck (Kane en de eigenaren).

import { NextResponse, type NextRequest } from 'next/server'
import { vereisLifeosToegang } from '@/lib/lifeos/admin'
import { dagSleutelNl } from '@/lib/lifeos/leads/leads'
import { isUuid } from '@/lib/lifeos/leads/toegang'
import { leesCheckInvoer } from '@/lib/lifeos/pt-dashboard/clubcheck'
import { verwijderClubcheck, voegClubcheckToe, wijzigClubcheck } from '@/lib/lifeos/pt-dashboard/clubcheck-opslag'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const GEEN_CACHE = { 'Cache-Control': 'private, no-store' } as const
const fout = (tekst: string, status: number) => NextResponse.json({ fout: tekst }, { status, headers: GEEN_CACHE })

async function lees(req: NextRequest): Promise<Record<string, unknown>> {
  const ruw: unknown = await req.json().catch(() => null)
  return typeof ruw === 'object' && ruw !== null ? (ruw as Record<string, unknown>) : {}
}

export async function POST(req: NextRequest) {
  const toegang = await vereisLifeosToegang(req)
  if (toegang instanceof NextResponse) return toegang
  const invoer = leesCheckInvoer(await lees(req), dagSleutelNl(new Date()))
  if ('fout' in invoer) return fout(invoer.fout, 400)
  const id = await voegClubcheckToe(toegang.admin, toegang.userId, invoer)
  if (!id) return fout('Opslaan mislukt. Probeer het opnieuw.', 502)
  return NextResponse.json({ id }, { status: 201, headers: GEEN_CACHE })
}

export async function PUT(req: NextRequest) {
  const toegang = await vereisLifeosToegang(req)
  if (toegang instanceof NextResponse) return toegang
  const body = await lees(req)
  if (typeof body.id !== 'string' || !isUuid(body.id)) return fout('Ongeldige invoer.', 400)
  const invoer = leesCheckInvoer(body, dagSleutelNl(new Date()))
  if ('fout' in invoer) return fout(invoer.fout, 400)
  const uit = await wijzigClubcheck(toegang.admin, toegang.userId, body.id, invoer)
  if (uit === 'niet_gevonden') return fout('Deze club check bestaat niet (meer).', 404)
  if (uit === 'db') return fout('Opslaan mislukt. Probeer het opnieuw.', 502)
  return NextResponse.json({ id: body.id }, { headers: GEEN_CACHE })
}

export async function DELETE(req: NextRequest) {
  const toegang = await vereisLifeosToegang(req)
  if (toegang instanceof NextResponse) return toegang
  const body = await lees(req)
  if (typeof body.id !== 'string' || !isUuid(body.id)) return fout('Ongeldige invoer.', 400)
  const uit = await verwijderClubcheck(toegang.admin, toegang.userId, body.id)
  if (uit === 'niet_gevonden') return fout('Deze club check bestaat niet (meer).', 404)
  if (uit === 'db') return fout('Verwijderen mislukt. Probeer het opnieuw.', 502)
  return NextResponse.json({ ok: true }, { headers: GEEN_CACHE })
}
