// GET /api/pt/[code]/financials/export?<filters>&rapport=<sleutel|alles>
// Een echte .xlsx met precies dezelfde werkbladen en filters als de pagina
// Rapportages (`rapportage()` is voor beide de bron). Elke export staat in het auditlog.

import { NextResponse, type NextRequest } from 'next/server'
import { dagSleutelNl } from '@/lib/lifeos/leads/leads'
import { foutAntwoord } from '@/lib/lifeos/leads/toegang'
import { logAudit } from '@/lib/lifeos/pt-financials/audit'
import { leesFilters } from '@/lib/lifeos/pt-financials/filters'
import { laadInvoer, laadMeta } from '@/lib/lifeos/pt-financials/opslag'
import { leesRapport, RAPPORTEN, rapportage } from '@/lib/lifeos/pt-financials/rapportage'
import { finApi } from '@/lib/lifeos/pt-financials/toegang'
import { maakXlsx } from '@/lib/lifeos/pt-financials/xlsx-schrijver'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

interface Context {
  params: Promise<{ code: string }>
}

function bestandsnaam(label: string, rapport: string): string {
  const schoon = `${label} ${rapport}`.normalize('NFKD').replace(/[^\w\s-]/g, '').trim().replace(/\s+/g, '-').toLowerCase()
  return `pt-financials-${schoon || 'export'}.xlsx`
}

export async function GET(req: NextRequest, ctx: Context) {
  const { code } = await ctx.params
  const t = await finApi(req, code)
  if (t instanceof NextResponse) return t
  const meta = await laadMeta(t.admin, t.link.userId)
  if (!meta) return foutAntwoord('De gegevens konden niet worden gelezen.', 502)
  const zoek = Object.fromEntries(req.nextUrl.searchParams.entries())
  const f = leesFilters(zoek, dagSleutelNl(new Date()), {
    vestigingen: meta.vestigingen.map((v) => v.id),
    pts: meta.medewerkers.map((m) => m.id),
    categorieen: meta.categorieen.map((c) => c.id),
  })
  const invoer = await laadInvoer(t.admin, t.link.userId, meta, f.periode)
  if (!invoer) return foutAntwoord('De gegevens konden niet worden gelezen.', 502)
  const keuze = leesRapport(zoek.rapport)
  const alles = rapportage(invoer, f, meta)
  const bladen = keuze === 'alles' ? RAPPORTEN.map((r) => alles[r.sleutel]) : [alles[keuze]]
  const bytes = maakXlsx(bladen)
  await logAudit(t.admin, t.link, 'export_gemaakt', `Excel ${keuze === 'alles' ? 'alle rapportages' : (RAPPORTEN.find((r) => r.sleutel === keuze)?.label ?? keuze)}, ${f.periode.label}`, null, { filters: zoek })
  return new NextResponse(Buffer.from(bytes), {
    headers: {
      'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'Content-Disposition': `attachment; filename="${bestandsnaam(f.periode.label, keuze === 'alles' ? 'rapportages' : keuze)}"`,
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
    },
  })
}
