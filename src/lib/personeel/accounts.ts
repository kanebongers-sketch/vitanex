// ─── Personeelsapp: accounts, sessies en wachtwoordlinks (SERVER-ONLY) ──────
// Wachtwoorden als scrypt-hash, tokens alleen als sha256 in de database (de
// bouwstenen van de PT-app). Functie en clubs komen bij elk verzoek vers uit
// pa_medewerkers, dus een wijziging of uit dienst telt meteen.

import type { SupabaseClient } from '@supabase/supabase-js'
import { hashPin, nieuwSessieToken, pinKlopt, tokenHash } from '@/lib/lifeos/leads/pin'
import type { Sessie } from './afscherming'
import {
  AANRAAK_MS, LINK_GELDIG_MS, MAX_LINKS_PER_UUR, SESSIE_BELEID, leesInlognaam, sessieLeeft, sessieVanMedewerker, type AccountSoort, type LinkSoort,
} from './inlog-regels'
import { VESTIGING_LABEL, isVestiging, type Vestiging } from './vestigingen'

export interface Wie {
  accountId: string
  naam: string
  sessie: Sessie
  /** De persoon in de PT-app, voor de link naar de eigen PT-pagina. */
  ptLinkId: string | null
}

interface MedewerkerRij { id: string; naam: string; email: string | null; laag: string; vestigingen: unknown; pt_link_id: string | null; actief: boolean }
export interface AccountRij {
  id: string
  user_id: string
  soort: AccountSoort
  vestiging: string | null
  actief: boolean
  wachtwoord_hash: string | null
  /** Leeg = nog nooit ingelogd geweest. */
  laatst_actief_op: string | null
  medewerker: MedewerkerRij | null
}

const ACCOUNT = 'id, user_id, soort, vestiging, actief, wachtwoord_hash, laatst_actief_op, medewerker:pa_medewerkers(id, naam, email, laag, vestigingen, pt_link_id, actief)'

function wieIs(a: AccountRij | null, userId: string): Wie | null {
  if (!a || a.user_id !== userId || !a.actief) return null
  if (a.soort === 'clubcomputer') {
    if (!isVestiging(a.vestiging)) return null
    return { accountId: a.id, naam: `Clubcomputer ${VESTIGING_LABEL[a.vestiging]}`, ptLinkId: null, sessie: { laag: 'clubcomputer', vestigingen: [a.vestiging], pt: false } }
  }
  const m = a.medewerker
  const sessie = m?.actief ? sessieVanMedewerker(m) : null
  return m && sessie ? { accountId: a.id, naam: m.naam, ptLinkId: m.pt_link_id, sessie } : null
}

/** Wie hoort bij deze cookie? Null = niet (meer) ingelogd. */
export async function leesWie(admin: SupabaseClient, userId: string, token: string, nu: Date): Promise<Wie | null> {
  const hash = tokenHash(token)
  const { data, error } = await admin.from('pa_sessies').select(`verloopt_op, laatst_gebruikt_op, account:pa_accounts(${ACCOUNT})`).eq('token_hash', hash).maybeSingle()
  if (error || !data) return null
  const s = data as unknown as { verloopt_op: string; laatst_gebruikt_op: string; account: AccountRij | null }
  if (!s.account || !sessieLeeft(s.account.soort, s.verloopt_op, s.laatst_gebruikt_op, nu)) return null
  const wie = wieIs(s.account, userId)
  if (wie && nu.getTime() - new Date(s.laatst_gebruikt_op).getTime() > AANRAAK_MS) {
    const op = nu.toISOString()
    await Promise.all([
      admin.from('pa_sessies').update({ laatst_gebruikt_op: op }).eq('token_hash', hash),
      admin.from('pa_accounts').update({ laatst_actief_op: op }).eq('id', wie.accountId),
    ])
  }
  return wie
}

export interface NieuweSessie { token: string; maxAgeSec: number }

async function maakSessie(admin: SupabaseClient, accountId: string, soort: AccountSoort, nu: Date): Promise<NieuweSessie | null> {
  const token = nieuwSessieToken()
  const { maxMs } = SESSIE_BELEID[soort]
  const { error } = await admin.from('pa_sessies').insert({
    token_hash: tokenHash(token), account_id: accountId, verloopt_op: new Date(nu.getTime() + maxMs).toISOString(), laatst_gebruikt_op: nu.toISOString(),
  })
  if (error) return null
  await admin.from('pa_accounts').update({ laatst_actief_op: nu.toISOString() }).eq('id', accountId)
  return { token, maxAgeSec: Math.floor(maxMs / 1000) }
}

export async function stopSessie(admin: SupabaseClient, token: string): Promise<void> {
  await admin.from('pa_sessies').delete().eq('token_hash', tokenHash(token))
}

export async function stopAlleSessies(admin: SupabaseClient, accountId: string): Promise<boolean> {
  const { error } = await admin.from('pa_sessies').delete().eq('account_id', accountId)
  return !error
}

/** Het account bij een inlognaam; null = geen (actief) account, 'db' = lezen mislukt. */
async function zoekAccount(admin: SupabaseClient, userId: string, naam: unknown): Promise<AccountRij | null | 'db'> {
  const n = leesInlognaam(naam)
  if (!n) return null
  let q = admin.from('pa_accounts').select(ACCOUNT).eq('user_id', userId).eq('actief', true)
  if (n.soort === 'clubcomputer') q = q.eq('soort', 'clubcomputer').eq('vestiging', n.vestiging)
  else {
    const { data, error } = await admin.from('pa_medewerkers').select('id').eq('user_id', userId).eq('actief', true).eq('email', n.email).maybeSingle()
    if (error) return 'db'
    if (!data) return null
    q = q.eq('medewerker_id', (data as { id: string }).id)
  }
  const { data, error } = await q.maybeSingle()
  return error ? 'db' : (data as unknown as AccountRij | null)
}

// Een nep-hash, zodat een onbekende naam even lang duurt als een bekende.
const NEP_HASH = hashPin(nieuwSessieToken())

export type InlogUitkomst = { staat: 'ok'; sessie: NieuweSessie } | { staat: 'fout' } | { staat: 'db' }

/**
 * Inloggen. Onbekend, verkeerd en geblokkeerd geven precies hetzelfde antwoord.
 * `bron` = het netwerk van de bezoeker; blokkeren gaat per account en netwerk.
 */
export async function logIn(admin: SupabaseClient, userId: string, naam: unknown, wachtwoord: string, nu: Date, bron: string): Promise<InlogUitkomst> {
  const a = await zoekAccount(admin, userId, naam)
  if (a === 'db') return { staat: 'db' }
  if (!a?.wachtwoord_hash || !wieIs(a, userId)) {
    pinKlopt(wachtwoord, NEP_HASH)
    return { staat: 'fout' }
  }
  const van = tokenHash(`${a.id}:${bron}`)
  const { data: mag, error } = await admin.rpc('pa_inlog_poging', { p_account: a.id, p_bron: van })
  if (error) return { staat: 'db' }
  const klopt = pinKlopt(wachtwoord, a.wachtwoord_hash)
  if (mag !== true || !klopt) return { staat: 'fout' }
  const { error: e2 } = await admin.from('pa_inlog_pogingen').delete().eq('account_id', a.id).eq('bron', van)
  const sessie = e2 ? null : await maakSessie(admin, a.id, a.soort, nu)
  return sessie ? { staat: 'ok', sessie } : { staat: 'db' }
}

export type Houder = { medewerkerId: string } | { vestiging: Vestiging }

/** Het bestaande account van een medewerker of clubcomputer; null = er is er geen, 'db' = lezen mislukt. */
export async function bestaandAccount(admin: SupabaseClient, userId: string, wie: Houder): Promise<AccountRij | null | 'db'> {
  const q = admin.from('pa_accounts').select(ACCOUNT).eq('user_id', userId)
  const { data, error } = await ('medewerkerId' in wie ? q.eq('medewerker_id', wie.medewerkerId) : q.eq('soort', 'clubcomputer').eq('vestiging', wie.vestiging)).maybeSingle()
  return error ? 'db' : (data as unknown as AccountRij | null)
}

/** Het account van een medewerker of clubcomputer, aangemaakt als het er nog niet is. */
export async function accountVoor(admin: SupabaseClient, userId: string, wie: Houder): Promise<AccountRij | null> {
  const lees = async (): Promise<AccountRij | null> => {
    const a = await bestaandAccount(admin, userId, wie)
    return a === 'db' ? null : a
  }
  const bestaand = await lees()
  if (bestaand) return bestaand
  // Twee keer tegelijk: de tweede loopt op de unieke sleutel en leest daarna de eerste.
  await admin.from('pa_accounts').insert({ user_id: userId, ...('medewerkerId' in wie ? { soort: 'medewerker', medewerker_id: wie.medewerkerId } : { soort: 'clubcomputer', vestiging: wie.vestiging }) })
  return lees()
}

/**
 * Een eenmalige link; alleen de hash blijft bewaard. Een nieuwe uitnodiging
 * maakt alle open links ongeldig; "vergeten" alleen eerdere van die soort, anders
 * kan een vreemde een uitnodiging laten vervallen.
 */
export async function maakLink(admin: SupabaseClient, accountId: string, soort: LinkSoort, nu: Date): Promise<string | null> {
  const token = nieuwSessieToken()
  const open = admin.from('pa_wachtwoord_links').update({ gebruikt_op: nu.toISOString() }).eq('account_id', accountId).is('gebruikt_op', null)
  const { error: e1 } = await (soort === 'vergeten' ? open.eq('soort', 'vergeten') : open)
  if (e1) return null
  const { error } = await admin.from('pa_wachtwoord_links').insert({
    token_hash: tokenHash(token), account_id: accountId, soort, verloopt_op: new Date(nu.getTime() + LINK_GELDIG_MS[soort]).toISOString(), aangemaakt_op: nu.toISOString(),
  })
  return error ? null : token
}

export interface VergetenMail { naam: string; email: string; token: string }

/** Wachtwoord vergeten: een link als er een account met mail bij hoort. Verandert verder niets. */
export async function vergeten(admin: SupabaseClient, userId: string, naam: unknown, nu: Date): Promise<VergetenMail | null> {
  const a = await zoekAccount(admin, userId, naam)
  if (a === null || a === 'db' || !a.medewerker?.email || !wieIs(a, userId)) return null
  const { count, error } = await admin.from('pa_wachtwoord_links').select('token_hash', { count: 'exact', head: true })
    .eq('account_id', a.id).eq('soort', 'vergeten').gte('aangemaakt_op', new Date(nu.getTime() - 3_600_000).toISOString())
  if (error || (count ?? 0) >= MAX_LINKS_PER_UUR) return null
  const token = await maakLink(admin, a.id, 'vergeten', nu)
  return token ? { naam: a.medewerker.naam, email: a.medewerker.email, token } : null
}

type LinkAccount = { accountId: string; soort: AccountSoort; naam: string; inlognaam: string }

/** Voor wie is deze link? Null = verlopen, gebruikt of onbekend. */
export async function linkVoor(admin: SupabaseClient, userId: string, token: string, nu: Date): Promise<LinkAccount | null> {
  const { data, error } = await admin.from('pa_wachtwoord_links').select(`verloopt_op, gebruikt_op, account:pa_accounts(${ACCOUNT})`).eq('token_hash', tokenHash(token)).maybeSingle()
  if (error || !data) return null
  const l = data as unknown as { verloopt_op: string; gebruikt_op: string | null; account: AccountRij | null }
  const wie = wieIs(l.account, userId)
  if (!l.account || !wie || l.gebruikt_op !== null || new Date(l.verloopt_op).getTime() <= nu.getTime()) return null
  return { accountId: l.account.id, soort: l.account.soort, naam: wie.naam, inlognaam: l.account.medewerker?.email ?? l.account.vestiging ?? '' }
}

/** Het wachtwoord kiezen met een link: een keer te gebruiken, daarna overal opnieuw inloggen. */
export async function kiesWachtwoord(admin: SupabaseClient, link: LinkAccount, token: string, wachtwoord: string, nu: Date): Promise<NieuweSessie | 'verlopen' | 'db'> {
  const op = nu.toISOString()
  const { data, error } = await admin.from('pa_wachtwoord_links').update({ gebruikt_op: op }).eq('token_hash', tokenHash(token)).is('gebruikt_op', null).select('account_id')
  if (error) return 'db'
  if (!data || data.length !== 1) return 'verlopen'
  if (!(await stopAlleSessies(admin, link.accountId))) return 'db'
  // Ook andere open links en oude blokkades vervallen.
  const [l, p] = await Promise.all([
    admin.from('pa_wachtwoord_links').update({ gebruikt_op: op }).eq('account_id', link.accountId).is('gebruikt_op', null),
    admin.from('pa_inlog_pogingen').delete().eq('account_id', link.accountId),
  ])
  if (l.error || p.error) return 'db'
  const { error: e2 } = await admin.from('pa_accounts').update({ wachtwoord_hash: hashPin(wachtwoord), wachtwoord_op: op, pogingen: 0, pogingen_sinds: null }).eq('id', link.accountId)
  return e2 ? 'db' : ((await maakSessie(admin, link.accountId, link.soort, nu)) ?? 'db')
}

export interface AccountStand { medewerkerId: string | null; vestiging: Vestiging | null; heeftWachtwoord: boolean; laatstActief: string | null }

/** Wie al kan inloggen, voor Team en Beheer. Null = lezen mislukt. */
export async function haalAccounts(admin: SupabaseClient, userId: string): Promise<AccountStand[] | null> {
  const { data, error } = await admin.from('pa_accounts').select('medewerker_id, vestiging, wachtwoord_op, laatst_actief_op').eq('user_id', userId).eq('actief', true)
  if (error) return null
  return ((data ?? []) as Record<string, unknown>[]).map((r) => ({
    medewerkerId: typeof r.medewerker_id === 'string' ? r.medewerker_id : null,
    vestiging: isVestiging(r.vestiging) ? r.vestiging : null,
    heeftWachtwoord: typeof r.wachtwoord_op === 'string',
    laatstActief: typeof r.laatst_actief_op === 'string' ? r.laatst_actief_op : null,
  }))
}
