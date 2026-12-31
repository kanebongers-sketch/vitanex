import { describe, expect, it } from 'vitest'
import { nepSupabase, type Tabellen } from '@/lib/lifeos/pt-dashboard/nep-supabase.test-helper'
import { ACTIES, voerUit } from './acties'
import type { Sessie } from './afscherming'
import { testSessie } from './club-keuze'
import { REGELS } from './poort'

// Elke schrijfactie, echt uitgevoerd op een database in het geheugen: wat van
// Budel is blijft voor iemand uit Someren onaantastbaar.

const id = (n: number) => `10000000-0000-4000-8000-${String(n).padStart(12, '0')}`
const B = { trainer: id(1), dienst: id(2), taak: id(3), notitie: id(4), zaak: id(5), afwezig: id(6), mededeling: id(7), taaknotitie: id(8), ruil: id(10), openDienst: id(11) }
const S = { trainer: id(21), dienst: id(22), taak: id(23), notitie: id(24), zaak: id(25), afwezig: id(26), mededeling: id(27), taaknotitie: id(28), ruil: id(30), openDienst: id(31) }
const PT_NOTITIE = id(40)
const MANAGER_S = id(41)
const BEIDE = id(42)

function data(): Tabellen {
  const u = { user_id: 'u' }
  const club = (x: typeof B, v: string) => ({
    pa_medewerkers: [{ ...u, id: x.trainer, laag: 'trainer', vestigingen: [v], actief: true, naam: 'x' }],
    pa_diensten: [
      { ...u, id: x.dienst, vestiging: v, medewerker_id: x.trainer, uur_status: 'doorgegeven', soort: 'werk', datum: '2026-12-01', begin: '06:00', eind: '08:00' },
      { ...u, id: x.openDienst, vestiging: v, medewerker_id: null, uur_status: 'gepland', soort: 'werk', datum: '2026-12-01', begin: '13:00', eind: '15:00' },
    ],
    pa_taken: [{ ...u, id: x.taak, vestiging: v, actief: true, titel: 'taak' }],
    pa_notities: [{ ...u, id: x.notitie, plek: v, titel: 'oud', inhoud: '' }],
    pa_clubzaken: [{ ...u, id: x.zaak, vestiging: v, soort: 'inkoop', status: 'open' }],
    pa_afwezigheid: [{ ...u, id: x.afwezig, medewerker_id: x.trainer, soort: 'verlof', status: 'aangevraagd', van: '2026-12-01', tot: '2026-12-02' }],
    pa_rooster_notities: [{ ...u, id: x.mededeling, vestiging: v }],
    pa_taak_notities: [{ ...u, id: x.taaknotitie, vestiging: v }],
    pa_ruilverzoeken: [{ ...u, id: x.ruil, dienst_id: x.dienst, van_medewerker: x.trainer, status: 'open' }],
  })
  const b = club(B, 'budel')
  const s = club(S, 'someren')
  const uit: Tabellen = {}
  for (const k of Object.keys(b) as (keyof typeof b)[]) uit[k] = [...b[k], ...s[k]]
  uit.pa_notities.push({ ...u, id: PT_NOTITIE, plek: 'pt', titel: 'oud', inhoud: '' })
  uit.pa_medewerkers.push({ ...u, id: MANAGER_S, laag: 'clubmanager', vestigingen: ['someren'], actief: true }, { ...u, id: BEIDE, laag: 'trainer', vestigingen: ['someren', 'budel'], actief: true })
  uit.pa_clubzaak_routes = [{ ...u, soort: 'inkoop', behandelaars: [MANAGER_S] }]
  return uit
}

/** Is er iets veranderd, het logboek niet meegeteld? */
const anders = (na: Tabellen, voor: Tabellen): boolean => Object.keys(voor).some((k) => JSON.stringify(na[k]) !== JSON.stringify(voor[k]))

async function doe(sessie: Sessie, onderdeel: string, actie: string, b: Record<string, unknown>) {
  const tabellen = data()
  const voor = data()
  const uit = await voerUit({ admin: nepSupabase(tabellen), userId: 'u', sessie, door: 'Test' }, onderdeel, { actie, ...b })
  return { uit, tabellen, gewijzigd: anders(tabellen, voor) }
}

const dienst = (v: string, mw: string | null) => ({ vestiging: v, datum: '2026-12-01', begin: '08:00', eind: '12:00', medewerkerId: mw })
const taak = (v: string) => ({ vestiging: v, titel: 'Nieuw', soort: 'dagelijks', dagen: [1] })
const lid = (vestigingen: string[], laag = 'trainer') => ({ naam: 'Nieuw', laag, vestigingen, kleur: 'zand' })
const zaak = (v: string) => ({ vestiging: v, soort: 'facilitair', titel: 'Kapot' })

/** Per actie een poging die de gegevens van Budel raakt. */
const OP_BUDEL: [string, string, Record<string, unknown>][] = [
  ['rooster', 'nieuw', dienst('budel', null)], ['rooster', 'nieuw', dienst('someren', B.trainer)],
  ['rooster', 'wijzig', { id: B.dienst, ...dienst('someren', null) }], ['rooster', 'wijzig', { id: S.dienst, ...dienst('budel', null) }],
  ['rooster', 'verwijder', { id: B.dienst }], ['rooster', 'neem', { id: B.openDienst, medewerkerId: S.trainer }], ['rooster', 'neem', { id: S.openDienst, medewerkerId: B.trainer }],
  ['rooster', 'kopieerWeek', { maandag: '2026-11-30', vestiging: 'budel' }], ['rooster', 'notitie', { vestiging: 'budel', datum: '2026-12-01', tekst: 'x' }],
  ['rooster', 'notitieWeg', { id: B.mededeling }], ['rooster', 'ruilAanbieden', { dienstId: B.dienst, medewerkerId: B.trainer }],
  ['rooster', 'ruilOvernemen', { id: B.ruil, medewerkerId: S.trainer }], ['rooster', 'ruilBeslis', { id: B.ruil, goed: false }], ['rooster', 'ruilIntrekken', { id: B.ruil }],
  ['uren', 'doorgeven', { id: B.dienst, begin: '08:00', eind: '12:00', pauzeMin: 0 }], 
  ['uren', 'terug', { id: B.dienst }], ['uren', 'verwerkt', { ids: [B.dienst] }],
  ['afwezig', 'melden', { medewerkerId: B.trainer, soort: 'verlof', van: '2026-12-01', tot: '2026-12-02' }], ['afwezig', 'beter', { id: B.afwezig, datum: '2026-12-02' }], ['afwezig', 'beslis', { id: B.afwezig, goed: true }],
  ['afwezig', 'intrekken', { id: B.afwezig }], ['afwezig', 'annuleer', { id: B.afwezig }], ['afwezig', 'ziekWeg', { id: B.afwezig }],
  ['team', 'nieuw', lid(['budel'])], ['team', 'nieuw', lid(['someren', 'budel'])], ['team', 'wijzig', { id: B.trainer, ...lid(['someren']) }], ['team', 'wijzig', { id: S.trainer, ...lid(['someren', 'budel']) }],
  ['team', 'wijzig', { id: BEIDE, ...lid(['someren']) }], ['team', 'uitDienst', { id: B.trainer }], ['team', 'uitDienst', { id: BEIDE }],
  ['taken', 'nieuw', taak('budel')], ['taken', 'wijzig', { id: B.taak, ...taak('someren') }], ['taken', 'wijzig', { id: S.taak, ...taak('budel') }], ['taken', 'weg', { id: B.taak }],
  ['taken', 'afvinken', { taakId: B.taak, datum: '2026-12-01' }], ['taken', 'notitie', { vestiging: 'budel', datum: '2026-12-01', tekst: 'x' }], ['taken', 'notitieWeg', { id: B.taaknotitie }],
  ['taken', 'afsluitronde', { vestiging: 'budel', naam: 'x' }],
  ['smartcom', 'gelezen', { id: id(99), medewerkerId: B.trainer }],
  ['beheer', 'uitnodigen', { id: B.trainer }], ['beheer', 'uitnodigen', { id: BEIDE }], ['beheer', 'uitloggen', { id: B.trainer }], ['beheer', 'uitloggen', { vestiging: 'budel' }], ['beheer', 'clubcomputer', { vestiging: 'someren' }],
  ['team', 'wijzig', { id: BEIDE, ...lid(['someren', 'budel']) }],
  ['inrichten', 'vestiging', { vestiging: 'budel' }], ['inrichten', 'takenKopieren', { van: 'someren', naar: ['budel'] }],
  ['instellingen', 'onderdeel', { vestiging: 'budel', onderdeel: 'notities', aan: false }],
  ['instellingen', 'teller', { vestiging: 'budel', ids: [B.taak], teller: 'poets' }], ['instellingen', 'teller', { vestiging: 'someren', ids: [S.taak, B.taak], teller: 'poets' }],
  ['notities', 'nieuw', { plek: 'budel', titel: 'x' }], ['notities', 'wijzig', { id: B.notitie, plek: 'someren', titel: 'x' }], ['notities', 'vastzetten', { id: B.notitie, vastgezet: true }], ['notities', 'weg', { id: B.notitie }],
  ['clubzaken', 'nieuw', zaak('budel')], ['clubzaken', 'status', { id: B.zaak, status: 'klaar' }], ['clubzaken', 'weg', { id: B.zaak }], ['clubzaken', 'route', { soort: 'inkoop' }],
]

describe('poort', () => {
  it('elke actie heeft een regel en elke regel een actie', () => {
    const plat = (x: Record<string, Record<string, unknown>>) => Object.entries(x).flatMap(([o, a]) => Object.keys(a).map((k) => `${o}.${k}`)).sort()
    expect(plat(REGELS)).toEqual(plat(ACTIES))
  })
  it.each(OP_BUDEL)('Someren kan niets van Budel raken: %s %s', async (onderdeel, actie, b) => {
    for (const laag of ['clubmanager', 'trainer', 'clubcomputer'] as const) {
      const r = await doe(testSessie(laag), onderdeel, actie, b)
      expect(r.uit, laag).toBeNull()
      expect(r.gewijzigd, laag).toBe(false)
    }
  })
  it('een onbekend record is hetzelfde als geen toegang', async () => {
    for (const x of [undefined, null, '', 'abc', id(98), [S.notitie, 'x']]) expect((await doe(testSessie('clubmanager'), 'notities', 'weg', { id: x })).uit).toBeNull()
  })
})

describe('notities per club', () => {
  const m = testSessie('clubmanager')
  it('de eigen club kan schrijven, wijzigen, vastzetten en verwijderen', async () => {
    expect((await doe(m, 'notities', 'nieuw', { plek: 'someren', titel: 'x' })).uit?.ok).toBe(true)
    expect((await doe(m, 'notities', 'vastzetten', { id: S.notitie, vastgezet: true })).uit?.ok).toBe(true)
    expect((await doe(m, 'notities', 'weg', { id: S.notitie })).gewijzigd).toBe(true)
  })
  it('een notitie verhuist nooit naar een andere club, ook niet door de regiomanager', async () => {
    const r = await doe(testSessie('regio'), 'notities', 'wijzig', { id: B.notitie, plek: 'someren', titel: 'nieuw' })
    expect(r.tabellen.pa_notities.find((n) => n.id === B.notitie)).toMatchObject({ plek: 'budel', titel: 'nieuw' })
  })
  it('het boek van PT is alleen voor PT', async () => {
    expect((await doe(m, 'notities', 'nieuw', { plek: 'pt', titel: 'x' })).uit).toBeNull()
    expect((await doe(testSessie('clubcomputer'), 'notities', 'vastzetten', { id: PT_NOTITIE, vastgezet: true })).uit).toBeNull()
    expect((await doe({ laag: 'trainer', id: S.trainer, vestigingen: ['someren'], pt: false }, 'notities', 'wijzig', { id: PT_NOTITIE, plek: 'pt', titel: 'x' })).uit).toBeNull()
    expect((await doe({ laag: 'trainer', id: S.trainer, vestigingen: ['someren'], pt: true }, 'notities', 'wijzig', { id: PT_NOTITIE, plek: 'pt', titel: 'x' })).uit?.ok).toBe(true)
  })
  it('de clubcomputer verwijdert geen notities', async () => {
    expect((await doe(testSessie('clubcomputer'), 'notities', 'weg', { id: S.notitie })).uit).toBeNull()
  })
})

describe('tellers', () => {
  it('de clubmanager kiest de teller van de eigen taken, een trainer en de clubcomputer niet', async () => {
    const kies = (laag: 'clubmanager' | 'trainer' | 'clubcomputer', teller: string) => doe(testSessie(laag), 'instellingen', 'teller', { vestiging: 'someren', ids: [S.taak], teller })
    const r = await kies('clubmanager', 'poets')
    expect(r.uit?.ok).toBe(true)
    expect(r.tabellen.pa_taken.find((t) => t.id === S.taak)).toMatchObject({ teller: 'poets' })
    expect((await kies('clubmanager', 'iets')).uit?.ok).toBe(false)
    for (const laag of ['trainer', 'clubcomputer'] as const) expect((await kies(laag, 'poets')).uit).toBeNull()
  })
})

describe('instellingen', () => {
  it('de clubmanager zet een onderdeel uit in de eigen club, een trainer niet, en uren blijft altijd aan', async () => {
    const zet = (laag: 'clubmanager' | 'trainer' | 'clubcomputer', onderdeel: string) => doe(testSessie(laag), 'instellingen', 'onderdeel', { vestiging: 'someren', onderdeel, aan: false })
    expect((await zet('clubmanager', 'notities')).uit?.ok).toBe(true)
    expect((await zet('clubmanager', 'uren')).uit?.ok).toBe(false)
    expect((await zet('trainer', 'notities')).uit).toBeNull()
    expect((await zet('clubcomputer', 'notities')).uit).toBeNull()
  })
})

describe('binnen de eigen club', () => {
  const trainer: Sessie = { laag: 'trainer', id: S.trainer, vestigingen: ['someren'], pt: false }
  const m = testSessie('clubmanager')
  it('een trainer handelt alleen namens zichzelf', async () => {
    expect((await doe({ ...trainer, id: BEIDE }, 'uren', 'doorgeven', { id: S.dienst, begin: '08:00', eind: '12:00', pauzeMin: 0 })).uit).toBeNull()
    expect((await doe(trainer, 'rooster', 'neem', { id: S.openDienst, medewerkerId: BEIDE })).uit).toBeNull()
    expect((await doe(trainer, 'afwezig', 'melden', { medewerkerId: BEIDE, soort: 'verlof', van: '2026-12-01', tot: '2026-12-02' })).uit).toBeNull()
    expect((await doe({ ...trainer, id: undefined }, 'rooster', 'neem', { id: S.openDienst, medewerkerId: S.trainer })).uit).toBeNull()
  })
  it('een invaller geeft de eigen uren in een andere club door, van een ander nooit', async () => {
    const uren = { begin: '08:00', eind: '12:00', pauzeMin: 0 }
    const invaller: Sessie = { ...trainer, id: B.trainer }
    expect((await doe(invaller, 'uren', 'doorgeven', { id: B.dienst, ...uren })).uit?.ok).toBe(true)
    expect((await doe(invaller, 'uren', 'doorgeven', { id: S.dienst, ...uren })).uit).toBeNull()
    expect((await doe(trainer, 'uren', 'doorgeven', { id: B.openDienst, ...uren })).uit).toBeNull()
    expect((await doe({ ...m, id: MANAGER_S, test: undefined }, 'uren', 'doorgeven', { id: B.dienst, ...uren })).uit).toBeNull()
  })
  it('een trainer meldt zich nooit ziek via de app, de clubmanager voert het in', async () => {
    const ziek = { medewerkerId: S.trainer, soort: 'ziek', van: '2026-12-01', tot: null }
    expect((await doe(trainer, 'afwezig', 'melden', ziek)).uit).toBeNull()
  })
  it('een trainer trekt alleen het eigen verlof en het eigen ruilaanbod in', async () => {
    const collega: Sessie = { ...trainer, id: BEIDE }
    expect((await doe(trainer, 'afwezig', 'intrekken', { id: S.afwezig })).uit?.ok).toBe(true)
    expect((await doe(trainer, 'rooster', 'ruilIntrekken', { id: S.ruil })).uit?.ok).toBe(true)
    expect((await doe(collega, 'afwezig', 'intrekken', { id: S.afwezig })).uit).toBeNull()
    expect((await doe(collega, 'rooster', 'ruilIntrekken', { id: S.ruil })).uit).toBeNull()
  })
  it('met een eigen login bevestig je zelf dat je iets gelezen hebt, alleen voor jezelf', async () => {
    for (const s of [trainer, { ...m, id: MANAGER_S, test: undefined } as Sessie]) {
      const tabellen: Tabellen = { ...data(), pa_protocollen: [{ user_id: 'u', id: id(77), versie: 2, gepubliceerd: true }] }
      const uit = await voerUit({ admin: nepSupabase(tabellen), userId: 'u', sessie: s, door: 'Test' }, 'smartcom', { actie: 'gelezen', id: id(77), versie: 2 })
      expect(uit?.ok).toBe(true)
      expect(tabellen.pa_protocol_gelezen).toMatchObject([{ medewerker_id: s.id, versie: 2 }])
    }
    expect((await doe(trainer, 'smartcom', 'gelezen', { id: id(77), versie: 2, medewerkerId: BEIDE })).uit).toBeNull()
  })
  it('van een invaller uit een andere club zegt de melding nooit ziek of verlof', async () => {
    const tabellen = data()
    Object.assign(tabellen.pa_diensten.find((d) => d.id === S.openDienst)!, { medewerker_id: B.trainer })
    Object.assign(tabellen.pa_afwezigheid.find((a) => a.id === B.afwezig)!, { status: 'goedgekeurd' })
    const uit = await voerUit({ admin: nepSupabase(tabellen), userId: 'u', sessie: m, door: 'Test' }, 'rooster', { actie: 'wijzig', id: S.openDienst, ...dienst('someren', B.trainer) })
    expect(uit?.ok).toBe(false)
    expect(JSON.stringify(uit)).not.toMatch(/ziek|verlof/)
  })
  it('een trainer plant, keurt en beheert niets', async () => {
    for (const [o, a, b] of [['rooster', 'nieuw', dienst('someren', null)], ['uren', 'verwerkt', { ids: [S.dienst] }], ['team', 'nieuw', lid(['someren'])], ['afwezig', 'beslis', { id: S.afwezig, goed: true }], ['taken', 'weg', { id: S.taak }], ['clubzaken', 'nieuw', zaak('someren')]] as const) {
      expect((await doe(trainer, o, a, b)).uit, `${o} ${a}`).toBeNull()
    }
  })
  it('de clubmanager werkt in de eigen club', async () => {
    expect((await doe(m, 'rooster', 'nieuw', dienst('someren', S.trainer))).uit?.ok).toBe(true)
    expect((await doe(m, 'uren', 'doorgeven', { id: S.dienst, begin: '06:00', eind: '08:00', pauzeMin: 0 })).uit?.ok).toBe(true)
    expect((await doe(m, 'team', 'nieuw', lid(['someren']))).uit?.ok).toBe(true)
    expect((await doe(m, 'team', 'wijzig', { id: S.trainer, ...lid(['someren']) })).uit?.ok).toBe(true)
    expect((await doe(m, 'taken', 'nieuw', taak('someren'))).uit?.ok).toBe(true)
    expect((await doe(m, 'clubzaken', 'weg', { id: S.zaak })).uit?.ok).toBe(true)
  })
  it('een clubmanager maakt niemand clubmanager of eigenaar', async () => {
    for (const laag of ['clubmanager', 'eigenaar']) {
      expect((await doe(m, 'team', 'nieuw', lid(['someren'], laag))).uit).toBeNull()
      expect((await doe(m, 'team', 'wijzig', { id: S.trainer, ...lid(['someren'], laag) })).uit).toBeNull()
    }
    expect((await doe(m, 'team', 'wijzig', { id: MANAGER_S, ...lid(['someren']) })).uit).toBeNull()
  })
  it('een aangewezen behandelaar handelt die soort af voor alle clubs', async () => {
    const s: Sessie = { laag: 'clubmanager', id: MANAGER_S, vestigingen: ['someren'], pt: false }
    expect((await doe(s, 'clubzaken', 'status', { id: B.zaak, status: 'klaar' })).uit?.ok).toBe(true)
  })
  it('de regiomanager kan overal bij', async () => {
    expect((await doe(testSessie('regio'), 'uren', 'doorgeven', { id: B.dienst, begin: '06:00', eind: '08:00', pauzeMin: 0 })).uit?.ok).toBe(true)
  })
})

describe('logboek', () => {
  it('legt vast wie wat deed, zonder inhoud', async () => {
    const r = await doe(testSessie('clubmanager'), 'notities', 'nieuw', { plek: 'someren', titel: 'GEHEIM' })
    expect(r.tabellen.pa_logboek).toHaveLength(1)
    expect(r.tabellen.pa_logboek[0]).toMatchObject({ door: 'Test', laag: 'clubmanager', onderdeel: 'notities', actie: 'nieuw', vestiging: 'someren' })
    expect(JSON.stringify(r.tabellen.pa_logboek)).not.toContain('GEHEIM')
  })
  it('een vel dat zichzelf opslaat vult het logboek niet, en houdt vastgezet en de laatste stand bij', async () => {
    const t = data()
    t.pa_notities[1].vastgezet = true
    const c = { admin: nepSupabase(t), userId: 'u', sessie: testSessie('clubmanager'), door: 'Test' }
    const een = await voerUit(c, 'notities', { actie: 'wijzig', id: S.notitie, plek: 'someren', titel: 'a' })
    t.pa_logboek[0].op = new Date().toISOString()
    const versie = een?.ok ? een.waarde.bijgewerktOp : null
    expect(typeof versie).toBe('string')
    expect((await voerUit(c, 'notities', { actie: 'wijzig', id: S.notitie, plek: 'someren', titel: 'ab', bijgewerktOp: versie }))?.ok).toBe(true)
    expect(t.pa_logboek).toHaveLength(1)
    expect(t.pa_notities.find((n) => n.id === S.notitie)).toMatchObject({ titel: 'ab', vastgezet: true })
    expect((await voerUit(c, 'notities', { actie: 'wijzig', id: S.notitie, plek: 'someren', titel: 'oud vel', bijgewerktOp: '2020-01-01T00:00:00Z' }))?.ok).toBe(false)
    expect(t.pa_notities.find((n) => n.id === S.notitie)?.titel).toBe('ab')
  })
  it('een geweigerde poging verandert niets en staat er niet in', async () => {
    expect((await doe(testSessie('trainer'), 'notities', 'weg', { id: S.notitie })).tabellen.pa_logboek ?? []).toHaveLength(0)
  })
})
