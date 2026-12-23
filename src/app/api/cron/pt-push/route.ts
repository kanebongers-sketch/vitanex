// ─── GET /api/cron/pt-push — de dagelijkse melding voor elke PT'er ──────────
// Werkdagen 's ochtends (pg_cron 'pt-push', migratie 505). Per PT'er met
// meldingen aan: wat er vandaag openstaat (`ptTaken`), als een melding zonder
// namen (`pushMelding`). Niets dringends: geen melding.
//
// Slot: het gedeelde CRON_SECRET (fail-closed). Versturen alleen met
// PT_PUSH_ACTIEF=1 en geldige VAPID-sleutels; anders 503 en er gebeurt niets.
// Idempotent: per PT'er per dag een rij in pt_push_log; wie die insert wint,
// verstuurt. Kwam de melding op geen enkel toestel aan, dan gaat de claim terug.

import { type NextRequest, NextResponse } from 'next/server'
import { createLifeosAdminClient, lifeosUserId } from '@/lib/lifeos/admin'
import { geheimGelijk } from '@/lib/lifeos/auth/geheim'
import { dagSleutelNl } from '@/lib/lifeos/leads/leads'
import { haalPtTeamGegevens } from '@/lib/lifeos/pt-dashboard/team-opslag'
import { haalDossierStand } from '@/lib/lifeos/pt-dashboard/dossier-opslag'
import { pushMelding, ptTaken } from '@/lib/lifeos/pt-dashboard/pt-taken'
import { abonnementenPerPt, markeerGebruikt, wisAbonnementen } from '@/lib/lifeos/pt-push/opslag'
import { ptPushActief, ptVapidSleutels } from '@/lib/lifeos/pt-push/sleutels'
import { stuurNaarToestellen, type PushDeps } from '@/lib/club/push/versturen'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const ICOON = '/icons/pt-192.png'

function antwoord(body: Record<string, unknown>, status = 200): NextResponse {
  return NextResponse.json(body, { status, headers: { 'Cache-Control': 'no-store' } })
}

export async function GET(req: NextRequest): Promise<Response> {
  const gegeven = req.headers.get('x-cron-secret') ?? req.nextUrl.searchParams.get('secret')
  if (!geheimGelijk(process.env.CRON_SECRET ?? '', gegeven)) return antwoord({ fout: 'Unauthorized' }, 401)
  const sleutels = ptVapidSleutels(process.env)
  if (!ptPushActief(process.env) || !sleutels) return antwoord({ fout: 'Push staat uit (PT_PUSH_ACTIEF) of de VAPID-sleutels ontbreken.' }, 503)

  const admin = createLifeosAdminClient()
  const userId = lifeosUserId()
  const nu = new Date()
  const vandaag = dagSleutelNl(nu)

  const [abonnementen, team, links] = await Promise.all([
    abonnementenPerPt(admin, userId),
    haalPtTeamGegevens(admin, userId),
    admin.from('pt_lead_links').select('persoon_id, code').eq('user_id', userId).eq('rol', 'pt'),
  ])
  if (!abonnementen || !team || links.error) return antwoord({ fout: 'Gegevens niet gelezen.' }, 502)
  const codes = new Map(((links.data ?? []) as Array<{ persoon_id: string; code: string }>).map((l) => [l.persoon_id, l.code]))

  const deps: PushDeps = {
    omgeving: { actief: true, ingesteld: true },
    sleutels,
    post: async (v) => {
      try {
        const res = await fetch(v.url, { method: 'POST', headers: v.headers, body: new Uint8Array(v.body), redirect: 'manual', signal: AbortSignal.timeout(10_000), cache: 'no-store' })
        return res.status
      } catch {
        return null
      }
    },
  }

  let verstuurd = 0
  let niets = 0
  for (const [persoonId, toestellen] of abonnementen) {
    const code = codes.get(persoonId)
    if (!code || toestellen.length === 0) continue
    const leads = team.leads.get(persoonId) ?? []
    const klanten = team.klanten.get(persoonId) ?? []
    const stand = await haalDossierStand(admin, { userId, persoonId }, klanten.map((k) => k.id))
    const melding = pushMelding(ptTaken(leads, klanten, stand, vandaag))
    if (!melding) {
      niets++
      continue
    }
    const claim = await admin.from('pt_push_log').insert({ persoon_id: persoonId, dag: vandaag })
    if (claim.error) continue // al verstuurd vandaag (of de database hapert): niet dubbel
    const uit = await stuurNaarToestellen(toestellen, { ...melding, url: `/${code}`, icoon: ICOON, tag: `pt-dag-${vandaag}` }, deps, nu)
    await wisAbonnementen(admin, uit.weg)
    await markeerGebruikt(admin, uit.gelukt, nu)
    if (uit.verstuurd) verstuurd++
    else await admin.from('pt_push_log').delete().eq('persoon_id', persoonId).eq('dag', vandaag)
  }
  return antwoord({ ok: true, verstuurd, niets })
}
