import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { SupabaseClient } from '@supabase/supabase-js'
import { nepSupabase, type Rij, type Tabellen } from '@/lib/lifeos/pt-dashboard/nep-supabase.test-helper'
import { accountVoor, haalAccounts, kiesWachtwoord, leesWie, linkVoor, logIn, maakLink, stopSessie, vergeten } from './accounts'
import { voerUit } from './acties'
import type { Sessie } from './afscherming'
import { testSessie } from './club-keuze'
import { bouwInlogMail } from './inlog-mail'
import { leesInlognaam, sessieVanMedewerker } from './inlog-regels'

// Inloggen van begin tot eind op een database in het geheugen. De database-
// functie pa_inlog_poging (migratie 527) is hier nagebouwd.

const NU = new Date('2027-01-05T10:00:00Z')
const na = (ms: number) => new Date(NU.getTime() + ms)
const UUR = 3_600_000
const DAG = 24 * UUR
const TRAINER = '10000000-0000-4000-8000-000000000001'
const MANAGER = '10000000-0000-4000-8000-000000000002'
const GOED = 'Zwarte-Halter-2027'

let db: Tabellen
let admin: SupabaseClient

function koppel(r: Rij, naam: string, zoek: () => Rij | null): void {
  if (!(naam in r)) Object.defineProperty(r, naam, { get: zoek, enumerable: false })
}

function nepDb(): SupabaseClient {
  const kaal = nepSupabase(db)
  const vind = (tabel: string, id: unknown) => (db[tabel] ?? []).find((r) => r.id === id) ?? null
  return {
    from: (tabel: string) => {
      // Standaardwaarden uit de migratie.
      for (const a of db.pa_accounts) Object.assign(a, { actief: true, wachtwoord_hash: null, ...a })
      for (const l of db.pa_wachtwoord_links) l.gebruikt_op ??= null
      for (const a of db.pa_accounts) koppel(a, 'medewerker', () => vind('pa_medewerkers', a.medewerker_id))
      for (const t of ['pa_sessies', 'pa_wachtwoord_links']) for (const r of db[t]) koppel(r, 'account', () => vind('pa_accounts', r.account_id))
      return kaal.from(tabel)
    },
    rpc: async (_: string, { p_account, p_bron }: { p_account: string; p_bron: string }) => {
      let p = db.pa_inlog_pogingen.find((r) => r.account_id === p_account && r.bron === p_bron) as { mislukt: number; dicht?: boolean } | undefined
      if (!p) db.pa_inlog_pogingen.push((p = { account_id: p_account, bron: p_bron, mislukt: 0 } as unknown as { mislukt: number }) as unknown as Rij)
      if (p.dicht) return { data: false, error: null }
      if (++p.mislukt >= 5) p.dicht = true
      return { data: true, error: null }
    },
  } as unknown as SupabaseClient
}

beforeEach(() => {
  const u = { user_id: 'u', actief: true }
  db = {
    pa_medewerkers: [
      { ...u, id: TRAINER, naam: 'Test Trainer', email: 'trainer@voorbeeld.nl', laag: 'trainer', vestigingen: ['someren'], pt_link_id: null },
      { ...u, id: MANAGER, naam: 'Test Manager', email: 'manager@voorbeeld.nl', laag: 'clubmanager', vestigingen: ['budel'], pt_link_id: null },
    ],
    pa_accounts: [], pa_inlog_pogingen: [], pa_diensten: [], pa_ruilverzoeken: [], pa_sessies: [], pa_wachtwoord_links: [], pa_logboek: [],
  }
  admin = nepDb()
})

async function metWachtwoord(wie: Parameters<typeof accountVoor>[2]): Promise<string> {
  const a = await accountVoor(admin, 'u', wie)
  if (!a) throw new Error('geen account')
  const token = await maakLink(admin, a.id, 'eerste', NU)
  const link = await linkVoor(admin, 'u', token!, NU)
  const s = await kiesWachtwoord(admin, link!, token!, GOED, NU)
  if (typeof s === 'string') throw new Error(s)
  return s.token
}

describe('van uitnodiging tot ingelogd', () => {
  it('een trainer kiest een wachtwoord en is binnen met precies de eigen rechten', async () => {
    const token = await metWachtwoord({ medewerkerId: TRAINER })
    expect((await leesWie(admin, 'u', token, NU))?.sessie).toEqual({ id: TRAINER, laag: 'trainer', vestigingen: ['someren'], pt: false })
    expect((await logIn(admin, 'u', ' Trainer@Voorbeeld.nl ', GOED, NU, 'thuis')).staat).toBe('ok')
  })
  it('in de database staat nooit een wachtwoord of token zelf', async () => {
    const token = await metWachtwoord({ medewerkerId: TRAINER })
    const alles = JSON.stringify(db)
    expect(alles).not.toContain(GOED)
    expect(alles).not.toContain(token)
  })
  it('een clubcomputer logt in met de naam van de club en ziet alleen die club', async () => {
    const token = await metWachtwoord({ vestiging: 'budel' })
    expect((await leesWie(admin, 'u', token, NU))?.sessie).toEqual({ laag: 'clubcomputer', vestigingen: ['budel'], pt: false })
    expect((await logIn(admin, 'u', 'Budel', GOED, NU, 'thuis')).staat).toBe('ok')
    expect((await logIn(admin, 'u', 'someren', GOED, NU, 'thuis')).staat).toBe('fout')
  })
  it('uit dienst, een andere club of functie telt meteen', async () => {
    const token = await metWachtwoord({ medewerkerId: TRAINER })
    db.pa_medewerkers[0].vestigingen = ['bladel']
    expect((await leesWie(admin, 'u', token, NU))?.sessie.vestigingen).toEqual(['bladel'])
    db.pa_medewerkers[0].actief = false
    expect(await leesWie(admin, 'u', token, NU)).toBeNull()
    expect((await logIn(admin, 'u', 'trainer@voorbeeld.nl', GOED, NU, 'thuis')).staat).toBe('fout')
  })
  it('een sessie stopt na 14 dagen stil, na 30 dagen altijd en bij uitloggen', async () => {
    const token = await metWachtwoord({ medewerkerId: TRAINER })
    expect(await leesWie(admin, 'u', token, na(13 * DAG))).not.toBeNull()
    expect(await leesWie(admin, 'u', token, na(26 * DAG))).not.toBeNull()
    expect(await leesWie(admin, 'u', token, na(31 * DAG))).toBeNull()
    const twee = await metWachtwoord({ medewerkerId: MANAGER })
    expect(await leesWie(admin, 'u', twee, na(15 * DAG))).toBeNull()
    expect(await leesWie(admin, 'u', twee, NU)).not.toBeNull()
    await stopSessie(admin, twee)
    expect(await leesWie(admin, 'u', twee, NU)).toBeNull()
  })
  it('na vijf keer mis helpt ook het goede wachtwoord niet, met hetzelfde antwoord', async () => {
    await metWachtwoord({ medewerkerId: TRAINER })
    for (let i = 0; i < 5; i++) expect(await logIn(admin, 'u', 'trainer@voorbeeld.nl', 'fout', NU, 'thuis')).toEqual({ staat: 'fout' })
    expect(await logIn(admin, 'u', 'trainer@voorbeeld.nl', GOED, NU, 'thuis')).toEqual({ staat: 'fout' })
    expect(await logIn(admin, 'u', 'niemand@voorbeeld.nl', GOED, NU, 'thuis')).toEqual({ staat: 'fout' })
  })
  it('wie van buiten blijft gokken zet de club zelf niet op slot', async () => {
    await metWachtwoord({ vestiging: 'budel' })
    for (let i = 0; i < 9; i++) await logIn(admin, 'u', 'budel', 'fout', NU, 'vreemde')
    expect((await logIn(admin, 'u', 'budel', GOED, NU, 'vreemde')).staat).toBe('fout')
    expect((await logIn(admin, 'u', 'budel', GOED, NU, 'club')).staat).toBe('ok')
  })
  it('een vreemde die "vergeten" kiest maakt een uitnodiging niet ongeldig', async () => {
    const a = await accountVoor(admin, 'u', { medewerkerId: TRAINER })
    const uitnodiging = (await maakLink(admin, a!.id, 'eerste', NU))!
    const v = (await vergeten(admin, 'u', 'trainer@voorbeeld.nl', NU))!
    const link = await linkVoor(admin, 'u', uitnodiging, NU)
    expect(link).not.toBeNull()
    await kiesWachtwoord(admin, link!, uitnodiging, GOED, NU)
    expect(await linkVoor(admin, 'u', v.token, NU)).toBeNull()
  })
  it('een clubmanager neemt nooit het account van een trainer of PT over', async () => {
    vi.stubEnv('PT_MAIL_VAN', '')
    const manager: Sessie = { id: MANAGER, laag: 'clubmanager', vestigingen: ['someren'], pt: false }
    const doe = (sessie: Sessie, o: string, b: Record<string, unknown>) => voerUit({ admin, userId: 'u', sessie, door: 'x' }, o, b)
    const wijzig = (x: Record<string, unknown>) => ({ actie: 'wijzig', id: TRAINER, naam: 'Test Trainer', email: 'trainer@voorbeeld.nl', laag: 'trainer', vestigingen: ['someren'], kleur: 'zand', ...x })
    // Zonder account mag de clubmanager alles aan de eigen trainer wijzigen.
    expect((await doe(manager, 'team', wijzig({ email: 'nieuw@voorbeeld.nl' })))?.ok).toBe(true)
    expect((await doe(manager, 'team', wijzig({})))?.ok).toBe(true)
    await metWachtwoord({ medewerkerId: TRAINER })
    expect((await doe(manager, 'team', wijzig({ telefoon: '0612345678' })))?.ok).toBe(true)
    expect((await doe(manager, 'team', wijzig({ email: 'kwaad@voorbeeld.nl' })))?.ok).toBe(false)
    expect((await doe(manager, 'team', wijzig({ laag: 'pt' })))?.ok).toBe(false)
    expect(db.pa_medewerkers[0]).toMatchObject({ email: 'trainer@voorbeeld.nl', laag: 'trainer' })
    // Ook als het wachtwoord gewist is (nieuw adres door de regiomanager) ziet de clubmanager geen link.
    db.pa_accounts[0].wachtwoord_hash = null
    expect((await doe(manager, 'beheer', { actie: 'uitnodigen', id: TRAINER }))?.ok).toBe(false)
    db.pa_medewerkers[0].laag = 'pt'
    expect((await doe(manager, 'beheer', { actie: 'uitnodigen', id: TRAINER }))?.ok).toBe(false)
    expect((await doe(testSessie('regio'), 'beheer', { actie: 'uitnodigen', id: TRAINER }))?.ok).toBe(true)
    db.pa_medewerkers[0].vestigingen = []
    expect((await doe(testSessie('regio'), 'beheer', { actie: 'uitnodigen', id: TRAINER }))?.ok).toBe(false)
    vi.unstubAllEnvs()
  })
  it('uit dienst: begonnen diensten blijven op naam, komende worden open, ook met vooraf doorgegeven uren', async () => {
    const d = { user_id: 'u', vestiging: 'someren', medewerker_id: TRAINER, soort: 'werk', uur_status: 'gepland', begin: '08:00', eind: '12:00', gewerkt_begin: null }
    db.pa_diensten = [{ ...d, id: 'a', datum: '2099-01-01' }, { ...d, id: 'b', datum: '2099-01-02', uur_status: 'doorgegeven', gewerkt_begin: '08:00', gewerkt_eind: '12:00' }, { ...d, id: 'c', datum: new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Amsterdam' }), begin: '00:00', eind: '23:59' }]
    expect((await voerUit({ admin, userId: 'u', sessie: testSessie('regio'), door: 'x' }, 'team', { actie: 'uitDienst', id: TRAINER }))?.ok).toBe(true)
    expect(db.pa_diensten.map((x) => x.medewerker_id)).toEqual([null, null, TRAINER])
  })
  it('een link werkt een keer, verloopt, en een nieuwe maakt de oude ongeldig', async () => {
    const a = await accountVoor(admin, 'u', { medewerkerId: TRAINER })
    const oud = (await maakLink(admin, a!.id, 'eerste', NU))!
    const nieuw = (await maakLink(admin, a!.id, 'eerste', na(1000)))!
    expect(await linkVoor(admin, 'u', oud, na(2000))).toBeNull()
    expect(await linkVoor(admin, 'u', nieuw, na(8 * DAG))).toBeNull()
    const link = (await linkVoor(admin, 'u', nieuw, na(2000)))!
    expect(typeof (await kiesWachtwoord(admin, link, nieuw, GOED, na(2000)))).toBe('object')
    expect(await kiesWachtwoord(admin, link, nieuw, 'Ander-Wachtwoord-9', na(3000))).toBe('verlopen')
  })
  it('een nieuw wachtwoord logt alle andere apparaten uit', async () => {
    const eerst = await metWachtwoord({ medewerkerId: TRAINER })
    await metWachtwoord({ medewerkerId: TRAINER })
    expect(await leesWie(admin, 'u', eerst, NU)).toBeNull()
  })
  it('vergeten: hooguit drie links per uur, niets voor een onbekende of een clubcomputer', async () => {
    await metWachtwoord({ medewerkerId: TRAINER })
    await metWachtwoord({ vestiging: 'budel' })
    for (let i = 0; i < 3; i++) expect((await vergeten(admin, 'u', 'trainer@voorbeeld.nl', NU))?.email).toBe('trainer@voorbeeld.nl')
    expect(await vergeten(admin, 'u', 'trainer@voorbeeld.nl', NU)).toBeNull()
    expect(await vergeten(admin, 'u', 'trainer@voorbeeld.nl', na(2 * UUR))).not.toBeNull()
    expect(await vergeten(admin, 'u', 'niemand@voorbeeld.nl', NU)).toBeNull()
    expect(await vergeten(admin, 'u', 'budel', NU)).toBeNull()
  })
  it('een account van een andere eigenaar telt nooit', async () => {
    const token = await metWachtwoord({ medewerkerId: TRAINER })
    expect(await leesWie(admin, 'ander', token, NU)).toBeNull()
    expect((await logIn(admin, 'ander', 'trainer@voorbeeld.nl', GOED, NU, 'thuis')).staat).toBe('fout')
  })
  it('een clubmanager krijgt geen link te zien van iemand die al inlogt', async () => {
    vi.stubEnv('PT_MAIL_VAN', '')
    const manager: Sessie = { ...testSessie('clubmanager'), id: MANAGER, test: undefined }
    const nodig = (sessie: Sessie) => voerUit({ admin, userId: 'u', sessie, door: 'x' }, 'beheer', { actie: 'uitnodigen', id: TRAINER })
    const eerste = await nodig(manager)
    expect(eerste?.ok && String(eerste.waarde.link)).toMatch(/\/personeel\/inloggen#/)
    await metWachtwoord({ medewerkerId: TRAINER })
    expect((await nodig(manager))?.ok).toBe(false)
    expect((await nodig(testSessie('regio')))?.ok).toBe(true)
    vi.unstubAllEnvs()
  })
  it('het overzicht vertelt wie kan inloggen, zonder hash', async () => {
    await metWachtwoord({ medewerkerId: TRAINER })
    const lijst = await haalAccounts(admin, 'u')
    expect(lijst).toMatchObject([{ medewerkerId: TRAINER, heeftWachtwoord: true }])
    expect(JSON.stringify(lijst)).not.toContain('scrypt')
  })
})

describe('regels', () => {
  it('leest een inlognaam', () => {
    expect(leesInlognaam(' Budel ')).toEqual({ soort: 'clubcomputer', vestiging: 'budel' })
    expect(leesInlognaam('A@b.nl')).toEqual({ soort: 'medewerker', email: 'a@b.nl' })
    for (const x of [null, '', 'xyz', 5, 'a@b']) expect(leesInlognaam(x)).toBeNull()
  })
  it('een onbekende functie geeft geen toegang, een eigenaar is regio', () => {
    expect(sessieVanMedewerker({ id: 'x', laag: 'admin', vestigingen: ['budel'] })).toBeNull()
    expect(sessieVanMedewerker({ id: 'x', laag: 'eigenaar', vestigingen: null })?.laag).toBe('regio')
    expect(sessieVanMedewerker({ id: 'x', laag: 'pt', vestigingen: ['budel', 'mars'] })).toEqual({ id: 'x', laag: 'trainer', vestigingen: ['budel'], pt: true })
  })
  it('de mail heeft de link en geen gedachtestreepjes', () => {
    for (const s of ['eerste', 'vergeten'] as const) {
      const m = bouwInlogMail('Test Trainer', 'https://voorbeeld.nl/x#y', s)
      expect(m.tekst).toContain('https://voorbeeld.nl/x#y')
      expect(m.tekst + m.onderwerp).not.toMatch(/[—–]/)
    }
  })
})
