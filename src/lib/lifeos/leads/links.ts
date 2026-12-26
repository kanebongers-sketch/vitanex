// ─── LifeOS — PT-dashboard: link, pincode en sessie (SERVER-ONLY) ────────────
// Elke PT'er heeft een eigen pagina: fitfactorypt.nl/<naam> (bv. /joey). De naam is
// te raden, dus alles daarachter zit achter een pincode die de PT'er zelf kiest
// en Kane goedkeurt (migratie 351); daarna één keer inloggen per toestel.
// Een user_id, persoon_id of pin-hash gaat nooit naar de browser.

import type { SupabaseClient } from '@supabase/supabase-js'
import { isVergadering } from '@/lib/lifeos/agenda/vergadering'
import { CLUBS, type Club } from '@/lib/lifeos/pt-dashboard/clubs'
import { CODE_PATROON, isPinStatus, linkCodeVoor, type PinActie, type PinStatus } from './leads'
import {
  BEHEER_SESSIE_UUR, MAX_BLOKKADES, MAX_POGINGEN, MAX_SESSIES_PER_PERSOON, SESSIE_AANRAAK_MS, SESSIE_DAGEN, SESSIE_INACTIEF_DAGEN,
  blokkadeDuurMin, controleCode, hashPin, nieuwSessieToken, pinKlopt, tokenHash,
} from './pin'

/**
 * `pt` = een PT'er met eigen leads en klanten; `eigenaar` = kijkt mee met het
 * hele team (alleen lezen, eigen pincode); `beheerder` = Kane: ziet alles wat een
 * eigenaar ziet plus het beheer, en logt in via zijn MentaForce-hoofdaccount
 * (geen pincode — `pin_hash` blijft leeg, dus inloggen met een pin kan niet);
 * `clubmanager` = kijkt mee met zijn club(s) (migraties 366/367): leads, klanten en
 * prestaties per PT'er — zonder bedragen, dossiers of coachgesprekken.
 */
export type LinkRol = 'pt' | 'eigenaar' | 'beheerder' | 'clubmanager'
export const LINK_ROLLEN: readonly LinkRol[] = ['pt', 'eigenaar', 'beheerder', 'clubmanager']

/** Kijkt deze rol mee met (een deel van) het team i.p.v. eigen gegevens bij te houden? */
export function kijktMee(rol: LinkRol): boolean {
  return rol !== 'pt'
}

/** Mag deze rol omzet en prijzen zien? Alleen eigenaren en de beheerder. */
export function zietGeld(rol: LinkRol): boolean {
  return rol === 'eigenaar' || rol === 'beheerder'
}

/**
 * Mag deze rol klantdossiers zien (intake, metingen: gezondheidsgegevens) en de
 * coachgesprekken met PT'ers? Alleen eigenaren en de beheerder; een clubmanager
 * niet (AVG: alleen wie het echt nodig heeft).
 */
export function zietDossiers(rol: LinkRol): boolean {
  return rol === 'pt' || rol === 'eigenaar' || rol === 'beheerder'
}

/** Ziet deze rol de kleding van de PT'ers en de voorraad in Eersel? Eigenaren en de beheerder. */
export function zietKleding(rol: LinkRol): boolean {
  return rol === 'eigenaar' || rol === 'beheerder'
}

/**
 * Mag deze rol de algemene aandachtspunten ("Belangrijk" op het startscherm van
 * elke PT'er) beheren? Alleen de beheerder (Kane); eigenaren en clubmanagers niet.
 */
export function magAandachtspuntenBeheren(rol: LinkRol): boolean {
  return rol === 'beheerder'
}

/** Krijgt deze rol "Belangrijk" op het startscherm (punten afvinken, kledingmaten doorgeven)? Alleen PT'ers. */
export function krijgtBelangrijk(rol: LinkRol): boolean {
  return rol === 'pt'
}

/**
 * PT Financials (omzet, kosten, winst, tarieven, facturen): alleen Kane (beheerder)
 * en de eigenaren. Nooit een PT'er of clubmanager (besluit Kane 23-12-2026).
 * Elke pagina en API-route van de module controleert dit op de server.
 */
export function zietFinancials(rol: LinkRol): boolean {
  return rol === 'beheerder' || rol === 'eigenaar'
}

/** Ziet deze rol de coachgesprekken (open punten, verslagen) van het team? */
export function zietCoach(rol: LinkRol): boolean {
  return rol === 'eigenaar' || rol === 'beheerder'
}

/**
 * Ziet deze rol het groeiplan? Sinds 23-12-2026 (besluit Kane) weer iedereen,
 * ook de PT'ers: zij zien de acties voor PT'ers, hun cijfers en hun eigen
 * checkup-afspraak (zonder notitie).
 */
export function zietGroeiplan(rol: LinkRol): boolean {
  return LINK_ROLLEN.includes(rol)
}

/** Mag deze rol het groeiplan (focus, doelen per club, acties) aanpassen? Eigenaren en de beheerder; de rest leest. */
export function magGroeiplanAanpassen(rol: LinkRol): boolean {
  return rol === 'eigenaar' || rol === 'beheerder'
}

function leesRol(v: unknown): LinkRol {
  return LINK_ROLLEN.find((r) => r === v) ?? 'pt'
}

export interface LeadLink {
  rol: LinkRol
  userId: string
  persoonId: string
  code: string
  /** Voornaam van de PT'er, voor de begroeting op de pagina. */
  naam: string
  pinStatus: PinStatus
  /** SERVER-ONLY: nooit naar de browser. */
  pinHash: string | null
  mislukt: number
  geblokkeerdTot: string | null
  /** Hoe vaak de link achter elkaar geblokkeerd raakte (migratie 361); een goede pin of een reset zet 'm op 0. */
  blokkades: number
  /** Is het geheim al een wachtwoord (migratie 509)? Nee = nog een oude pincode van 6 cijfers. */
  wachtwoord: boolean
  /** Alleen bij een clubmanager: zijn club(s) (migratie 367); anders leeg. */
  clubs: readonly Club[]
}

const LINK_KOLOMMEN = 'rol, user_id, persoon_id, code, actief, pin_hash, pin_status, mislukt, geblokkeerd_tot, blokkades, clubs, wachtwoord_op'

/** Bij welke CRM-groep elke rol hoort: een PT'er zit in het PT-team, een eigenaar in management. */
const GROEP_VOOR_ROL: Record<LinkRol, string> = { pt: 'pt_team', eigenaar: 'management', beheerder: 'management', clubmanager: 'management' }

/**
 * De PT'er (of eigenaar) achter een code — alleen als de link actief is en de
 * persoon nog actief in de bijbehorende CRM-groep staat (PT-team of management).
 */
export async function vindLink(admin: SupabaseClient, code: string): Promise<LeadLink | null> {
  if (!CODE_PATROON.test(code)) return null
  // Link + persoon in één vraag (via de foreign key persoon_id → crm_personen):
  // elke PT-pagina begint hiermee, dus elk rondje naar de database telt.
  const samen = await admin
    .from('pt_lead_links')
    .select(`${LINK_KOLOMMEN}, persoon:crm_personen(naam, groep, status, user_id)`)
    .eq('code', code)
    .maybeSingle()
  // Vangnet: lukt de gecombineerde vraag niet (bv. de relatie is onbekend bij de
  // API), dan de oude weg met twee vragen — liever trager dan elke PT-pagina 404.
  const { data: link, error } = samen.error ? await admin.from('pt_lead_links').select(LINK_KOLOMMEN).eq('code', code).maybeSingle() : samen
  if (error || !link || link.actief !== true) return null

  const ruw: unknown = samen.error
    ? (await admin.from('crm_personen').select('naam, groep, status, user_id').eq('id', link.persoon_id).maybeSingle()).data
    : persoonUit(samen.data)
  const p = typeof ruw === 'object' && ruw !== null ? (ruw as { naam: string; groep: string; status: string; user_id: string }) : null
  const rol = leesRol(link.rol)
  if (!p || p.user_id !== link.user_id || p.groep !== GROEP_VOOR_ROL[rol] || p.status === 'inactief' || isVergadering(p.naam)) return null
  // Een clubmanager zonder (geldige) club ziet niets: liever een 404 dan per ongeluk alle clubs.
  const clubs = leesClubs(link.clubs)
  if (rol === 'clubmanager' && clubs.length === 0) return null
  return {
    rol,
    userId: link.user_id,
    persoonId: link.persoon_id,
    code: link.code,
    naam: String(p.naam).split(' ')[0],
    pinStatus: isPinStatus(link.pin_status) ? link.pin_status : 'geen',
    pinHash: link.pin_hash,
    mislukt: link.mislukt ?? 0,
    geblokkeerdTot: link.geblokkeerd_tot,
    blokkades: typeof link.blokkades === 'number' ? link.blokkades : 0,
    wachtwoord: link.wachtwoord_op != null,
    clubs: rol === 'clubmanager' ? clubs : [],
  }
}

/** De ingebedde persoon uit een `persoon:crm_personen(...)`-select (object, of soms een lijst van één). */
function persoonUit(rij: unknown): unknown {
  const p = typeof rij === 'object' && rij !== null ? (rij as { persoon?: unknown }).persoon : null
  return Array.isArray(p) ? p[0] : p
}

/** Een beheerder logt in via zijn hoofdaccount: op zijn link bestaat geen pincode, nooit. */
function zonderPincode(link: Pick<LeadLink, 'rol'>): boolean {
  return link.rol === 'beheerder'
}

// ─── Pincode ──────────────────────────────────────────────────────────────────

/** Tellers schoon: na een goede pin, een goedkeuring of een reset. */
const TELLERS_SCHOON = { mislukt: 0, geblokkeerd_tot: null, blokkades: 0 } as const

/**
 * De PT'er kiest een pin. Alleen als er nog geen is (of Kane 'm afwees/resette),
 * en nooit op een beheerderslink (die heeft geen pincode).
 */
export type KiesUitkomst = { staat: 'ok'; controle: string } | { staat: 'al_gekozen' } | { staat: 'geen_pincode' } | { staat: 'db' }

export async function kiesPin(admin: SupabaseClient, link: LeadLink, pin: string, nu: Date): Promise<KiesUitkomst> {
  if (zonderPincode(link)) return { staat: 'geen_pincode' }
  if (link.pinStatus !== 'geen') return { staat: 'al_gekozen' }
  const hash = hashPin(pin)
  const { data, error } = await admin
    .from('pt_lead_links')
    .update({ pin_hash: hash, pin_status: 'wacht', pin_aangevraagd_op: nu.toISOString(), wachtwoord_op: nu.toISOString(), ...TELLERS_SCHOON })
    .eq('persoon_id', link.persoonId)
    .eq('pin_status', 'geen')
    .neq('rol', 'beheerder')
    .select('persoon_id')
  if (error) return { staat: 'db' }
  return Array.isArray(data) && data.length === 1 ? { staat: 'ok', controle: controleCode(hash) } : { staat: 'al_gekozen' }
}

export type InlogUitkomst =
  | { staat: 'ok'; token: string; verlooptOp: Date }
  | { staat: 'fout'; over: number }
  /** Oude pincode klopte: kies nu een wachtwoord (geen sessie tot dan). */
  | { staat: 'kies_wachtwoord' }
  | { staat: 'geblokkeerd'; totOp: string }
  /** Te vaak geblokkeerd: dicht tot Kane de pincode reset. */
  | { staat: 'gesloten' }
  | { staat: 'niet_actief' }
  /** Een beheerderslink: inloggen gaat via het hoofdaccount. */
  | { staat: 'geen_pincode' }
  | { staat: 'db' }

/**
 * Pin controleren; goed → een nieuw sessietoken voor dit toestel.
 *
 * Bruteforce-rem in drie lagen (migraties 351 + 361):
 *   1. na MAX_POGINGEN foute pogingen een blokkade die per keer verdubbelt;
 *   2. na MAX_BLOKKADES blokkades gaat de link dicht tot Kane reset;
 *   3. de route erboven remt daarnaast per IP (toegang.ts).
 */
export async function logIn(admin: SupabaseClient, link: LeadLink, geheim: string, nu: Date): Promise<InlogUitkomst> {
  const fout = await controleer(admin, link, geheim, nu)
  if (fout) return fout
  // Nog een oude pincode: eerst een wachtwoord kiezen (zie `wijzigWachtwoord`), nog geen sessie.
  if (!link.wachtwoord) return { staat: 'kies_wachtwoord' }
  return nieuweSessie(admin, link, nu)
}

/**
 * Wachtwoord wijzigen met het huidige wachtwoord (of de oude pincode) als bewijs.
 * Zelfde rem als inloggen. Daarna is elk ander toestel uitgelogd en krijgt dit
 * toestel een nieuwe sessie. Of het nieuwe wachtwoord sterk genoeg is, toetst de route.
 */
export async function wijzigWachtwoord(admin: SupabaseClient, link: LeadLink, oud: string, nieuw: string, nu: Date): Promise<InlogUitkomst> {
  const fout = await controleer(admin, link, oud, nu)
  if (fout) return fout
  const { error } = await admin
    .from('pt_lead_links')
    .update({ pin_hash: hashPin(nieuw), wachtwoord_op: nu.toISOString(), ...TELLERS_SCHOON })
    .eq('persoon_id', link.persoonId)
    .eq('pin_status', 'actief')
    .neq('rol', 'beheerder')
  if (error) return { staat: 'db' }
  const { error: weg } = await admin.from('pt_lead_sessies').delete().eq('persoon_id', link.persoonId)
  if (weg) return { staat: 'db' }
  return nieuweSessie(admin, link, nu)
}

/** Het geheim controleren met de bruteforce-rem; null = klopt. */
async function controleer(admin: SupabaseClient, link: LeadLink, geheim: string, nu: Date): Promise<InlogUitkomst | null> {
  if (zonderPincode(link)) return { staat: 'geen_pincode' }
  if (link.pinStatus !== 'actief') return { staat: 'niet_actief' }
  if (link.blokkades >= MAX_BLOKKADES) return { staat: 'gesloten' }
  if (link.geblokkeerdTot && new Date(link.geblokkeerdTot).getTime() > nu.getTime()) return { staat: 'geblokkeerd', totOp: link.geblokkeerdTot }

  // Eerst een poging RESERVEREN (compare-and-set op de teller), dan pas het
  // geheim checken. Zo kunnen tien parallelle verzoeken niet allemaal "poging 1"
  // zijn: wie de race verliest, krijgt geen check.
  const poging = link.mislukt + 1
  const { data: gereserveerd, error: resFout } = await admin
    .from('pt_lead_links')
    .update({ mislukt: poging })
    .eq('persoon_id', link.persoonId)
    .eq('mislukt', link.mislukt)
    .select('persoon_id')
  if (resFout) return { staat: 'db' }
  if (!Array.isArray(gereserveerd) || gereserveerd.length !== 1) return { staat: 'fout', over: Math.max(0, MAX_POGINGEN - poging) }

  if (!pinKlopt(geheim, link.pinHash)) {
    if (poging < MAX_POGINGEN) return { staat: 'fout', over: MAX_POGINGEN - poging }
    return blokkeer(admin, link, nu)
  }
  await admin.from('pt_lead_links').update(TELLERS_SCHOON).eq('persoon_id', link.persoonId)
  return null
}

async function nieuweSessie(admin: SupabaseClient, link: LeadLink, nu: Date): Promise<InlogUitkomst> {
  const sessie = await maakSessie(admin, link.persoonId, nu)
  if (!sessie) return { staat: 'db' }
  await merkActief(admin, link.persoonId, nu)
  return { staat: 'ok', ...sessie }
}

/** De zoveelste blokkade: langer dicht dan de vorige keer, en na de laatste helemaal. */
async function blokkeer(admin: SupabaseClient, link: LeadLink, nu: Date): Promise<InlogUitkomst> {
  const blokkades = link.blokkades + 1
  const gesloten = blokkades >= MAX_BLOKKADES
  const totOp = gesloten ? null : new Date(nu.getTime() + blokkadeDuurMin(blokkades) * 60_000).toISOString()
  const { error } = await admin
    .from('pt_lead_links')
    .update({ mislukt: 0, geblokkeerd_tot: totOp, blokkades })
    .eq('persoon_id', link.persoonId)
  if (error) return { staat: 'db' }
  return totOp ? { staat: 'geblokkeerd', totOp } : { staat: 'gesloten' }
}

// ─── Sessies ──────────────────────────────────────────────────────────────────

interface NieuweSessie {
  token: string
  verlooptOp: Date
}

/**
 * Eén nieuwe sessie voor een toestel: alleen de hash gaat de database in. Ruimt
 * meteen op wat deze persoon niet meer nodig heeft (verlopen rijen, te veel
 * toestellen), zodat de tabel niet eindeloos groeit en een gelekte pin niet
 * onbeperkt toestellen kan aanmelden.
 */
async function maakSessie(admin: SupabaseClient, persoonId: string, nu: Date, duurMs = SESSIE_DAGEN * 24 * 60 * 60 * 1000): Promise<NieuweSessie | null> {
  const token = nieuwSessieToken()
  const verlooptOp = new Date(nu.getTime() + duurMs)
  const { error } = await admin.from('pt_lead_sessies').insert({
    token_hash: tokenHash(token),
    persoon_id: persoonId,
    verloopt_op: verlooptOp.toISOString(),
    laatst_gebruikt_op: nu.toISOString(),
  })
  if (error) return null
  await snoeiSessies(admin, persoonId, nu)
  return { token, verlooptOp }
}

/**
 * "Laatst actief" op de link (migratie 505): sessies worden opgeruimd, dit blijft
 * staan, zodat het teamoverzicht laat zien wie de app gebruikt. Hooguit een keer
 * per uur (zie `beoordeelSessie`). Een fout hier mag inloggen nooit tegenhouden.
 */
async function merkActief(admin: SupabaseClient, persoonId: string, nu: Date): Promise<void> {
  const { error } = await admin.from('pt_lead_links').update({ laatst_actief_op: nu.toISOString() }).eq('persoon_id', persoonId)
  if (error) console.warn('[pt-links] laatst actief niet bijgewerkt', error.message)
}

/** Verlopen sessies weg; daarna blijven hooguit MAX_SESSIES_PER_PERSOON van de nieuwste over. */
async function snoeiSessies(admin: SupabaseClient, persoonId: string, nu: Date): Promise<void> {
  await admin.from('pt_lead_sessies').delete().eq('persoon_id', persoonId).lt('verloopt_op', nu.toISOString())
  const { data } = await admin
    .from('pt_lead_sessies')
    .select('token_hash')
    .eq('persoon_id', persoonId)
    .order('aangemaakt_op', { ascending: false })
    .range(MAX_SESSIES_PER_PERSOON, MAX_SESSIES_PER_PERSOON + 99)
  const teVeel = (Array.isArray(data) ? (data as { token_hash: string }[]) : []).map((r) => r.token_hash)
  if (teVeel.length > 0) await admin.from('pt_lead_sessies').delete().in('token_hash', teVeel)
}

export interface SessieRij {
  persoon_id: string
  verloopt_op: string
  laatst_gebruikt_op: string | null
  aangemaakt_op: string
}

/**
 * De sessie achter een token, zonder te weten bij welke link — zodat een pagina
 * die tegelijk met de link kan opzoeken (één rondje minder). Null = geen sessie.
 */
export async function leesSessie(admin: SupabaseClient, token: string | undefined): Promise<SessieRij | null> {
  if (!token || token.length > 100) return null
  const { data } = await admin
    .from('pt_lead_sessies')
    .select('persoon_id, verloopt_op, laatst_gebruikt_op, aangemaakt_op')
    .eq('token_hash', tokenHash(token))
    .maybeSingle()
  return (data as SessieRij | null) ?? null
}

/**
 * Is dit toestel ingelogd op déze link (en is de pin nog actief)? Een sessie
 * verloopt hard na SESSIE_DAGEN en zacht na SESSIE_INACTIEF_DAGEN zonder gebruik;
 * "laatst gebruikt" wordt hooguit één keer per uur bijgewerkt.
 */
export async function sessieGeldig(admin: SupabaseClient, link: LeadLink, token: string | undefined, nu: Date): Promise<boolean> {
  if (!token || link.pinStatus !== 'actief' || token.length > 100) return false
  return beoordeelSessie(admin, link, token, await leesSessie(admin, token), nu)
}

/**
 * De regels van `sessieGeldig` op een al opgehaalde sessie: hoort hij bij deze
 * link, is hij niet verlopen of te lang stil? Verlopen → weg; anders hooguit één
 * keer per uur "laatst gebruikt" bijwerken.
 */
export async function beoordeelSessie(admin: SupabaseClient, link: LeadLink, token: string | undefined, data: SessieRij | null, nu: Date): Promise<boolean> {
  if (!token || link.pinStatus !== 'actief' || token.length > 100) return false
  const hash = tokenHash(token)
  if (!data || data.persoon_id !== link.persoonId) return false

  const t = nu.getTime()
  const laatst = new Date(data.laatst_gebruikt_op ?? data.aangemaakt_op).getTime()
  const verlopen = new Date(data.verloopt_op).getTime() <= t || Number.isNaN(laatst) || t - laatst > SESSIE_INACTIEF_DAGEN * 24 * 60 * 60 * 1000
  if (verlopen) {
    await admin.from('pt_lead_sessies').delete().eq('token_hash', hash)
    return false
  }
  if (t - laatst > SESSIE_AANRAAK_MS) {
    await admin.from('pt_lead_sessies').update({ laatst_gebruikt_op: nu.toISOString() }).eq('token_hash', hash)
    await merkActief(admin, link.persoonId, nu)
  }
  return true
}

/**
 * Kane in het dashboard: een gekozen pin goedkeuren of afwijzen, of resetten
 * (vergeten pin of dichtgelopen link → de PT'er kiest een nieuwe; alle toestellen
 * worden uitgelogd). Nooit op een beheerderslink: die heeft geen pincode, en een
 * reset zou 'm buitenspel zetten.
 */
export async function beoordeelPin(admin: SupabaseClient, userId: string, persoonId: string, actie: PinActie): Promise<'ok' | 'niet_gevonden' | 'db'> {
  const basis = admin.from('pt_lead_links')
  const query = actie === 'goedkeuren'
    ? basis.update({ pin_status: 'actief', ...TELLERS_SCHOON }).eq('pin_status', 'wacht')
    : basis.update({ pin_status: 'geen', pin_hash: null, pin_aangevraagd_op: null, wachtwoord_op: null, ...TELLERS_SCHOON })
  const { data, error } = await query.eq('user_id', userId).eq('persoon_id', persoonId).neq('rol', 'beheerder').select('persoon_id')
  if (error) return 'db'
  if (!Array.isArray(data) || data.length === 0) return 'niet_gevonden'
  if (actie !== 'goedkeuren') await admin.from('pt_lead_sessies').delete().eq('persoon_id', persoonId)
  return 'ok'
}

/** Wat het dashboard per PT'er over zijn lead-link weet. */
export interface LinkInfo {
  code: string
  pinStatus: PinStatus
  pinAangevraagdOp: string | null
  /** Bij een pin die op goedkeuring wacht: de controlecode om na te vragen (zie `controleCode`). */
  controle?: string
}

/** De controlecode alleen bij een wachtende pin; de hash zelf verlaat de server nooit. */
function controleVoor(pinStatus: string, pinHash: string | null): { controle?: string } {
  return pinStatus === 'wacht' && pinHash ? { controle: controleCode(pinHash) } : {}
}

/**
 * Elke PT'er in `team` heeft een link (/lead/<naam>); ontbrekende worden
 * aangemaakt. Geeft persoon_id → info terug. Een vergadering ("Vergadering Fit
 * Factory") is geen persoon en krijgt geen link.
 */
export async function zorgVoorLinks(
  admin: SupabaseClient,
  userId: string,
  team: readonly { id: string; naam: string }[],
): Promise<Map<string, LinkInfo>> {
  const mensen = team.filter((p) => !isVergadering(p.naam))
  const uit = new Map<string, LinkInfo>()
  if (mensen.length === 0) return uit
  const { data, error } = await admin.from('pt_lead_links').select('persoon_id, code, actief, pin_status, pin_aangevraagd_op, pin_hash')
  if (error) return uit
  const rijen = (data ?? []) as { persoon_id: string; code: string; actief: boolean; pin_status: string; pin_aangevraagd_op: string | null; pin_hash: string | null }[]
  const bezet = new Set(rijen.map((r) => r.code))
  for (const r of rijen) {
    if (r.actief) uit.set(r.persoon_id, { code: r.code, pinStatus: isPinStatus(r.pin_status) ? r.pin_status : 'geen', pinAangevraagdOp: r.pin_aangevraagd_op, ...controleVoor(r.pin_status, r.pin_hash) })
  }
  const bekend = new Set(rijen.map((r) => r.persoon_id))
  const nieuw = mensen.filter((p) => !bekend.has(p.id)).map((p) => {
    const code = linkCodeVoor(p.naam, bezet)
    bezet.add(code)
    return { persoon_id: p.id, user_id: userId, code }
  })
  if (nieuw.length > 0) {
    const { error: fout } = await admin.from('pt_lead_links').insert(nieuw)
    if (!fout) for (const n of nieuw) uit.set(n.persoon_id, { code: n.code, pinStatus: 'geen', pinAangevraagdOp: null })
  }
  return uit
}

/** Een eigenaar of clubmanager met zijn link, voor Beheer (pincode goedkeuren, managers beheren). */
export interface EigenaarLink extends LinkInfo {
  id: string
  naam: string
  rol: 'eigenaar' | 'clubmanager'
  /** Alleen bij een clubmanager; anders leeg. */
  clubs: readonly Club[]
  /** Voor de wekelijkse clubmail (alleen relevant bij een clubmanager). */
  email: string | null
}

/** De geldige clubs uit een `clubs`-kolom (text[]), zonder dubbelen, in vaste volgorde. */
export function leesClubs(ruw: unknown): Club[] {
  const lijst = Array.isArray(ruw) ? ruw : []
  return CLUBS.filter((c) => lijst.includes(c))
}

/** De actieve meekijkers met een pincode: eigenaren en clubmanagers (CRM-groep management). Null = lezen mislukt. */
export async function haalEigenaren(admin: SupabaseClient, userId: string): Promise<EigenaarLink[] | null> {
  const { data: links, error } = await admin
    .from('pt_lead_links')
    .select('persoon_id, code, pin_status, pin_aangevraagd_op, pin_hash, rol, clubs')
    .eq('user_id', userId)
    .in('rol', ['eigenaar', 'clubmanager'])
    .eq('actief', true)
  if (error || !Array.isArray(links)) return null
  const rijen = links as { persoon_id: string; code: string; pin_status: string; pin_aangevraagd_op: string | null; pin_hash: string | null; rol: string; clubs: unknown }[]
  if (rijen.length === 0) return []
  const { data: personen, error: fout } = await admin
    .from('crm_personen')
    .select('id, naam, groep, status, email')
    .eq('user_id', userId)
    .in('id', rijen.map((r) => r.persoon_id))
  if (fout) return null
  const actief = ((personen ?? []) as { id: string; naam: string; groep: string; status: string; email: string | null }[])
    .filter((p) => p.groep === GROEP_VOOR_ROL.eigenaar && p.status !== 'inactief')
  const naamVan = new Map(actief.map((p) => [p.id, p.naam]))
  const emailVan = new Map(actief.map((p) => [p.id, p.email]))
  return rijen.flatMap((r) => {
    const naam = naamVan.get(r.persoon_id)
    return naam
      ? [{
          id: r.persoon_id, naam, code: r.code, rol: r.rol === 'clubmanager' ? ('clubmanager' as const) : ('eigenaar' as const),
          clubs: leesClubs(r.clubs),
          email: emailVan.get(r.persoon_id) ?? null,
          pinStatus: isPinStatus(r.pin_status) ? r.pin_status : 'geen', pinAangevraagdOp: r.pin_aangevraagd_op, ...controleVoor(r.pin_status, r.pin_hash),
        }]
      : []
  }).sort((a, b) => a.rol.localeCompare(b.rol) || a.naam.localeCompare(b.naam, 'nl'))
}

/**
 * Een clubmanager toevoegen (Kane, onder Beheer): een CRM-persoon in management
 * plus een link met rol `clubmanager` en zijn club(s). De pincode kiest de manager
 * zelf; Kane keurt goed met de controlecode. Null = opslaan mislukt.
 */
export async function maakClubmanager(admin: SupabaseClient, userId: string, naam: string, clubs: readonly Club[]): Promise<{ id: string; code: string } | null> {
  if (clubs.length === 0) return null
  const { data: persoon, error } = await admin
    .from('crm_personen')
    .insert({ user_id: userId, naam, groep: GROEP_VOOR_ROL.clubmanager, status: 'actief' })
    .select('id')
    .single()
  if (error || !persoon) return null
  const { data: bestaand } = await admin.from('pt_lead_links').select('code')
  const bezet = new Set(((bestaand ?? []) as { code: string }[]).map((r) => r.code))
  const code = linkCodeVoor(naam, bezet)
  // `club` (oud, migratie 366) krijgt de eerste club mee voor oudere app-versies.
  const { error: fout } = await admin.from('pt_lead_links').insert({ persoon_id: persoon.id, user_id: userId, code, rol: 'clubmanager', clubs, club: clubs[0] })
  if (fout) {
    await admin.from('crm_personen').delete().eq('id', persoon.id).eq('user_id', userId)
    return null
  }
  return { id: persoon.id as string, code }
}

/** Het e-mailadres van een clubmanager (voor de clubmail) zetten of wissen. Alleen rol `clubmanager`. */
export async function zetClubmanagerEmail(admin: SupabaseClient, userId: string, persoonId: string, email: string | null): Promise<'ok' | 'niet_gevonden' | 'db'> {
  const { data: link } = await admin.from('pt_lead_links').select('persoon_id').eq('user_id', userId).eq('persoon_id', persoonId).eq('rol', 'clubmanager').maybeSingle()
  if (!link) return 'niet_gevonden'
  const { error } = await admin.from('crm_personen').update({ email }).eq('id', persoonId).eq('user_id', userId)
  return error ? 'db' : 'ok'
}

/** Een clubmanager stoppen: link uit, alle toestellen uitgelogd, CRM-persoon inactief. Alleen rol `clubmanager`. */
export async function stopClubmanager(admin: SupabaseClient, userId: string, persoonId: string): Promise<'ok' | 'niet_gevonden' | 'db'> {
  const { data, error } = await admin
    .from('pt_lead_links')
    .update({ actief: false })
    .eq('user_id', userId)
    .eq('persoon_id', persoonId)
    .eq('rol', 'clubmanager')
    .select('persoon_id')
  if (error) return 'db'
  if (!Array.isArray(data) || data.length === 0) return 'niet_gevonden'
  await admin.from('pt_lead_sessies').delete().eq('persoon_id', persoonId)
  await admin.from('crm_personen').update({ status: 'inactief' }).eq('id', persoonId).eq('user_id', userId)
  return 'ok'
}

/** Een pincode die op Kane's goedkeuring wacht, met de controlecode om na te vragen. */
export interface WachtendePin {
  persoonId: string
  naam: string
  rol: Exclude<LinkRol, 'beheerder'>
  clubs: Club[]
  controle: string | null
  aangevraagdOp: string | null
}

/** Alle wachtende pincodes (PT'ers, clubmanagers, eigenaren), oudste eerst. Null = lezen mislukt. */
export async function haalWachtendePins(admin: SupabaseClient, userId: string): Promise<WachtendePin[] | null> {
  const { data, error } = await admin
    .from('pt_lead_links')
    .select('persoon_id, rol, clubs, pin_hash, pin_aangevraagd_op, persoon:crm_personen(naam, status)')
    .eq('user_id', userId)
    .eq('actief', true)
    .eq('pin_status', 'wacht')
    .neq('rol', 'beheerder')
    .order('pin_aangevraagd_op', { ascending: true })
  if (error || !Array.isArray(data)) return null
  return (data as unknown[]).flatMap((ruw): WachtendePin[] => {
    const r = ruw as { persoon_id: string; rol: string; clubs: unknown; pin_hash: string | null; pin_aangevraagd_op: string | null }
    const p = persoonUit(ruw) as { naam?: string; status?: string } | null
    const rol = leesRol(r.rol)
    if (!p?.naam || p.status === 'inactief' || rol === 'beheerder') return []
    return [{
      persoonId: r.persoon_id, naam: p.naam, rol, clubs: rol === 'clubmanager' ? leesClubs(r.clubs) : [],
      controle: r.pin_hash ? controleCode(r.pin_hash) : null, aangevraagdOp: r.pin_aangevraagd_op,
    }]
  })
}

/** Voor de ochtendmail: wie (PT'er of eigenaar) koos een pincode die nog op jouw goedkeuring wacht? */
export async function pinSignalen(
  admin: SupabaseClient,
  userId: string,
  team: readonly { id: string; naam: string }[],
): Promise<{ naam: string; tekst: string }[]> {
  const [{ data, error }, eigenaren] = await Promise.all([
    team.length === 0
      ? Promise.resolve({ data: [] as { persoon_id: string }[], error: null })
      : admin.from('pt_lead_links').select('persoon_id').eq('user_id', userId).eq('pin_status', 'wacht').in('persoon_id', team.map((p) => p.id)),
    haalEigenaren(admin, userId),
  ])
  const wacht = new Set(error || !Array.isArray(data) ? [] : (data as { persoon_id: string }[]).map((r) => r.persoon_id))
  const pts = team
    .filter((p) => wacht.has(p.id))
    .map((p) => ({ naam: p.naam, tekst: `${p.naam} koos een wachtwoord voor de PT-app — keur goed in Fit Factory PT (Coach).` }))
  const eig = (eigenaren ?? [])
    .filter((e) => e.pinStatus === 'wacht')
    .map((e) => ({ naam: e.naam, tekst: `${e.naam} (${e.rol}) koos een wachtwoord voor de PT-app — keur goed in Fit Factory PT (Beheer).` }))
  return [...pts, ...eig]
}

/** Iemand op de ingang van fitfactorypt.nl: voornaam, link, rol en (bij een clubmanager) club(s). */
export interface Ingang {
  code: string
  naam: string
  rol: 'pt' | 'eigenaar' | 'clubmanager'
  clubs: readonly Club[]
}

/**
 * Voor de publieke ingang (fitfactorypt.nl): iedereen die er met een pincode
 * binnenkomt — PT'ers, clubmanagers en eigenaren — op voornaam. Alleen voornaam,
 * code, rol en club; de gegevens zitten achter de pincode. De beheerder (Kane)
 * staat er niet in: die logt in via zijn hoofdaccount.
 */
export async function haalIngangen(admin: SupabaseClient): Promise<Ingang[]> {
  const { data: links, error } = await admin
    .from('pt_lead_links')
    .select('persoon_id, code, rol, clubs, persoon:crm_personen(naam, groep, status)')
    .eq('actief', true)
    .in('rol', ['pt', 'eigenaar', 'clubmanager'])
  if (error || !Array.isArray(links)) return []
  return (links as unknown[])
    .flatMap((ruw): Ingang[] => {
      const l = ruw as { code: string; rol: string; clubs: unknown }
      const p = persoonUit(ruw) as { naam?: string; groep?: string; status?: string } | null
      const rol = leesRol(l.rol)
      if (rol === 'beheerder' || !p?.naam || p.groep !== GROEP_VOOR_ROL[rol] || p.status === 'inactief' || isVergadering(p.naam)) return []
      const clubs = rol === 'clubmanager' ? leesClubs(l.clubs) : []
      if (rol === 'clubmanager' && clubs.length === 0) return []
      return [{ code: l.code, naam: p.naam.split(' ')[0], rol, clubs }]
    })
    .sort((x, y) => x.naam.localeCompare(y.naam, 'nl'))
}

/**
 * Kane (beheerder) opent de PT-app vanuit zijn hoofdaccount: geen pincode, maar
 * een sessie op zijn beheerderslink. De aanroeper heeft de founder-gate al
 * gepasseerd. Null = geen actieve beheerderslink of opslaan mislukt.
 * `pin_status` moet 'actief' zijn, anders keurt `sessieGeldig` de sessie meteen
 * af en zou de pagina blijven herladen.
 */
export async function startBeheerSessie(
  admin: SupabaseClient,
  userId: string,
  nu: Date,
): Promise<{ code: string; token: string; verlooptOp: Date } | null> {
  const { data, error } = await admin
    .from('pt_lead_links')
    .select('persoon_id, code')
    .eq('user_id', userId)
    .eq('rol', 'beheerder')
    .eq('actief', true)
    .eq('pin_status', 'actief')
    .limit(1)
    .maybeSingle()
  if (error || !data) return null
  const sessie = await maakSessie(admin, data.persoon_id, nu, BEHEER_SESSIE_UUR * 60 * 60 * 1000)
  return sessie ? { code: data.code, ...sessie } : null
}

/** Dit toestel uitloggen: de sessie verdwijnt uit de database. */
export async function logUit(admin: SupabaseClient, token: string): Promise<void> {
  if (token.length > 100) return
  await admin.from('pt_lead_sessies').delete().eq('token_hash', tokenHash(token))
}
