// ─── LifeOS — PT-dashboard: het slot op de publieke API (SERVER-ONLY) ───────
// Link bestaat + dit toestel heeft een geldige sessie (pincode). Anders 404/401,
// zonder te vertellen wat er mist.

import { NextResponse, type NextRequest } from 'next/server'
import type { SupabaseClient } from '@supabase/supabase-js'
import { createLifeosAdminClient } from '@/lib/lifeos/admin'
import { kijktMee, sessieGeldig, vindLink, type LeadLink } from './links'
import { sessieCookieNaam } from './pin'

export const GEEN_CACHE = { 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex' } as const

const ALLEEN_MEEKIJKEN = 'Als eigenaar kijk je mee; aanpassen doet de PT\'er zelf.'

export function foutAntwoord(fout: string, status: number): NextResponse {
  return NextResponse.json({ fout }, { status, headers: GEEN_CACHE })
}

// ─── Zelfde oorsprong (CSRF, defense-in-depth naast SameSite=Lax) ─────────────

/** De publieke host van dit verzoek: achter een proxy staat die in X-Forwarded-Host. */
/**
 * De hosts waaronder de server dit verzoek ziet. Achter Render/Cloudflare kan
 * `x-forwarded-host` iets anders zijn dan `host` (bv. op fitfactorypt.nl); beide
 * zijn door de proxy gezet, niet door de pagina, dus beide tellen als "wij".
 */
function hostsVan(headers: Headers): string[] {
  const kandidaten = [headers.get('x-forwarded-host')?.split(',')[0], headers.get('host')]
  return kandidaten.flatMap((h) => (h && h.trim() ? [h.trim().toLowerCase()] : []))
}

/**
 * Komt dit verzoek van onze eigen pagina? Browsers sturen op een cross-site
 * fetch/formulier altijd `Sec-Fetch-Site` (modern) en/of `Origin` (elke POST);
 * dezelfde origin → `same-origin`, resp. een Origin met onze host. Een PWA in
 * standalone-modus of de Capacitor-schil laadt mentaforce.nl zelf en is dus
 * same-origin. Ontbreken beide koppen (geen browser), dan weigeren we ook.
 */
export function isZelfdeOorsprong(headers: Headers): boolean {
  const site = headers.get('sec-fetch-site')
  if (site) return site === 'same-origin'
  const origin = headers.get('origin')
  const hosts = hostsVan(headers)
  if (!origin || hosts.length === 0) return false
  try {
    return hosts.includes(new URL(origin).host.toLowerCase())
  } catch {
    return false
  }
}

/** Voor mutatie-routes: null als het verzoek van onze eigen pagina komt, anders een 403. */
export function eisZelfdeOorsprong(req: NextRequest): NextResponse | null {
  return isZelfdeOorsprong(req.headers) ? null : foutAntwoord('Dit verzoek komt niet van de app zelf.', 403)
}

/** Het IP van de bezoeker (voor rate-limiting); achter een proxy de eerste uit X-Forwarded-For. */
export function ipVan(req: NextRequest): string {
  return req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || req.headers.get('x-real-ip')?.trim() || 'onbekend'
}

export interface PtToegang {
  admin: SupabaseClient
  link: LeadLink
  /** Gezet als de beheerder namens een trainer werkt: zijn eigen persoon_id. */
  beheerderId?: string
}

/** De link achter de code, of een 404. */
export async function linkVoor(code: string): Promise<PtToegang | NextResponse> {
  const admin = createLifeosAdminClient()
  const link = await vindLink(admin, code)
  return link ? { admin, link } : foutAntwoord('Deze link werkt niet (meer).', 404)
}

/**
 * Als `linkVoor`, maar ook ingelogd met de pincode. Standaard alleen voor een
 * PT'er: een eigenaar kijkt mee maar schrijft geen leads of klanten
 * (anders zouden die op zijn naam belanden). `eigenaarMag` voor wat hij wel mag
 * (bv. een document openen).
 */
export async function ingelogdeLink(req: NextRequest, code: string, { eigenaarMag = false } = {}): Promise<PtToegang | NextResponse> {
  const r = await linkVoor(code)
  if (r instanceof NextResponse) return r
  const ok = await sessieGeldig(r.admin, r.link, req.cookies.get(sessieCookieNaam(r.link.code))?.value, new Date())
  if (!ok) return foutAntwoord('Je bent uitgelogd. Vernieuw de pagina en log opnieuw in.', 401)
  if (kijktMee(r.link.rol) && !eigenaarMag) return foutAntwoord(ALLEEN_MEEKIJKEN, 403)
  return r
}

/**
 * Is `persoonId` een trainer in het team: een actieve PT'er (pt_team), of de
 * beheerder zelf (die traint ook klanten)?
 */
async function isTrainer(admin: SupabaseClient, userId: string, beheerderId: string, persoonId: string): Promise<boolean> {
  if (persoonId === beheerderId) return true
  if (!isUuid(persoonId)) return false
  const { data } = await admin
    .from('crm_personen')
    .select('groep, status')
    .eq('id', persoonId)
    .eq('user_id', userId)
    .maybeSingle()
  return !!data && data.groep === 'pt_team' && data.status !== 'inactief'
}

/**
 * Toegang tot een klant of lead (bewerken, dossier). Een PT'er: alleen zijn
 * eigen rijen (de opslag filtert op zijn persoon_id). De beheerder: elke rij van
 * het team — de link wordt "als" de trainer van die rij, zodat dezelfde
 * opslagfuncties werken. Een eigenaar kijkt alleen mee (403).
 */
async function rijToegang(
  req: NextRequest,
  code: string,
  tabel: 'pt_klanten' | 'pt_leads',
  id: string,
  nietGevonden: string,
): Promise<PtToegang | NextResponse> {
  const r = await ingelogdeLink(req, code, { eigenaarMag: true })
  if (r instanceof NextResponse) return r
  if (r.link.rol === 'pt') return r
  if (r.link.rol !== 'beheerder') return foutAntwoord(ALLEEN_MEEKIJKEN, 403)
  const { data } = await r.admin.from(tabel).select('persoon_id').eq('id', id).eq('user_id', r.link.userId).maybeSingle()
  if (!data || !(await isTrainer(r.admin, r.link.userId, r.link.persoonId, data.persoon_id as string))) return foutAntwoord(nietGevonden, 404)
  return { admin: r.admin, link: { ...r.link, persoonId: data.persoon_id as string }, beheerderId: r.link.persoonId }
}

export function klantToegang(req: NextRequest, code: string, klantId: string): Promise<PtToegang | NextResponse> {
  return rijToegang(req, code, 'pt_klanten', klantId, 'Klant bestaat niet.')
}

export function leadToegang(req: NextRequest, code: string, leadId: string): Promise<PtToegang | NextResponse> {
  return rijToegang(req, code, 'pt_leads', leadId, 'Lead bestaat niet.')
}

/**
 * Toegang om een nieuwe klant of lead vast te leggen. Een PT'er: op zijn eigen
 * naam. De beheerder: bij de gekozen trainer (`trainerId` uit de body), anders
 * bij zichzelf.
 */
export async function nieuwToegang(req: NextRequest, code: string, trainerId: unknown): Promise<PtToegang | NextResponse> {
  const r = await ingelogdeLink(req, code, { eigenaarMag: true })
  if (r instanceof NextResponse) return r
  if (r.link.rol === 'pt') return r
  if (r.link.rol !== 'beheerder') return foutAntwoord(ALLEEN_MEEKIJKEN, 403)
  const doel = typeof trainerId === 'string' && trainerId ? trainerId : r.link.persoonId
  if (!(await isTrainer(r.admin, r.link.userId, r.link.persoonId, doel))) return foutAntwoord('Kies een trainer uit het team.', 400)
  return { admin: r.admin, link: { ...r.link, persoonId: doel }, beheerderId: r.link.persoonId }
}

/**
 * De nieuwe trainer als de beheerder een klant naar iemand anders verplaatst
 * (`trainerId` in de body), of null: geen beheerder, dezelfde trainer of geen
 * geldige trainer uit het team.
 */
export async function verplaatsNaar(r: PtToegang, trainerId: unknown): Promise<string | null> {
  if (!r.beheerderId || typeof trainerId !== 'string' || trainerId === r.link.persoonId) return null
  return (await isTrainer(r.admin, r.link.userId, r.beheerderId, trainerId)) ? trainerId : null
}

/** De `pin` uit de body, als die 6 cijfers is. */
/** Een wachtwoord (of nog een oude pincode) uit de body: een tekst van 1 tot 128 tekens, niet bijgeknipt. */
export function leesGeheim(body: unknown, veld = 'wachtwoord'): string | null {
  const w = typeof body === 'object' && body !== null ? (body as Record<string, unknown>)[veld] : null
  return typeof w === 'string' && w.length > 0 && w.length <= 128 ? w : null
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
export function isUuid(v: string): boolean {
  return UUID.test(v)
}
