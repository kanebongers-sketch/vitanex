// POST /api/pt/[code]/financials/import — een Sportivity-export inlezen.
// multipart: bestand, kolommen (json, optioneel), datum (YYYY-MM-DD, optioneel),
// btw (basispunten), bevestig ('1' = opslaan, anders alleen het voorbeeld).
// Alleen Kane en de eigenaren (finApi).

import { NextResponse, type NextRequest } from 'next/server'
import { GEEN_CACHE, eisZelfdeOorsprong, foutAntwoord } from '@/lib/lifeos/leads/toegang'
import { logAudit } from '@/lib/lifeos/pt-financials/audit'
import { analyseer, bevestig, leesBestand, MAX_IMPORT_BYTES } from '@/lib/lifeos/pt-financials/import-opslag'
import { laadMeta } from '@/lib/lifeos/pt-financials/opslag'
import { leesKolommen } from '@/lib/lifeos/pt-financials/sportivity'
import { finApi } from '@/lib/lifeos/pt-financials/toegang'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'
export const maxDuration = 60

interface Context {
  params: Promise<{ code: string }>
}

export async function POST(req: NextRequest, ctx: Context) {
  const vreemd = eisZelfdeOorsprong(req)
  if (vreemd) return vreemd
  const { code } = await ctx.params
  const t = await finApi(req, code)
  if (t instanceof NextResponse) return t

  const form = await req.formData().catch(() => null)
  const bestand = form?.get('bestand')
  if (!form || !(bestand instanceof File)) return foutAntwoord('Kies een bestand.', 400)
  if (bestand.size > MAX_IMPORT_BYTES) return foutAntwoord('Dit bestand is groter dan 10 MB.', 413)
  const bytes = new Uint8Array(await bestand.arrayBuffer())
  const gelezen = await leesBestand(bestand.name, bytes)
  if (!gelezen.ok) return foutAntwoord(gelezen.fout, 400)
  if (gelezen.tabel.rijen.length === 0) return foutAntwoord('Er staan geen regels in dit bestand.', 400)

  const kolomTekst = form.get('kolommen')
  let kolommen = null
  if (typeof kolomTekst === 'string' && kolomTekst) {
    let ruw: unknown = null
    try {
      ruw = JSON.parse(kolomTekst)
    } catch {
      return foutAntwoord('De gekozen kolommen konden niet worden gelezen.', 400)
    }
    kolommen = leesKolommen(ruw, gelezen.tabel.koppen.length)
    if (!kolommen) return foutAntwoord('De gekozen kolommen kloppen niet met dit bestand.', 400)
  }
  const datum = form.get('datum')
  const standaardDatum = typeof datum === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(datum) ? datum : null
  const btw = Number(form.get('btw'))
  const standaardBtw = Number.isInteger(btw) && btw >= 0 && btw <= 10000 ? btw : 2100

  const meta = await laadMeta(t.admin, t.link.userId)
  if (!meta) return foutAntwoord('De instellingen konden niet worden gelezen.', 502)
  const a = await analyseer(t.admin, t.link.userId, bytes, gelezen.tabel, kolommen, { standaardDatum, standaardBtw }, meta.vestigingen, meta.afgesloten)
  if (!a) return foutAntwoord('Het voorbeeld kon niet worden gemaakt.', 502)
  if (a.kolommen.klant === null && a.kolommen.klantnummer === null) return NextResponse.json({ ...a, waarschuwing: 'Kies welke kolom de klant is.' }, { headers: GEEN_CACHE })
  if (a.kolommen.bedrag === null) return NextResponse.json({ ...a, waarschuwing: 'Kies welke kolom het geïncasseerde bedrag is.' }, { headers: GEEN_CACHE })

  if (form.get('bevestig') !== '1') {
    await logAudit(t.admin, t.link, 'import_geupload', `Voorbeeld ${bestand.name}`, null, { regels: a.totaal.regels, nieuw: a.totaal.nieuw })
    return NextResponse.json(a, { headers: GEEN_CACHE })
  }
  const uit = await bevestig(t.admin, t.link, bestand.name, bytes, a)
  if (!uit.ok) return foutAntwoord(uit.fout, uit.status)
  return NextResponse.json(uit, { status: 201, headers: GEEN_CACHE })
}
