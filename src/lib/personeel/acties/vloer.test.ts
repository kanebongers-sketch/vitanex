import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { nepSupabase, type Tabellen } from '@/lib/lifeos/pt-dashboard/nep-supabase.test-helper'
import { voerUit } from '../acties'
import type { Sessie } from '../afscherming'
import { testSessie } from '../club-keuze'
import { MAX_PER_DAG } from '../clubzaken'

// Taken, Smartcom, notities en clubzaken op een database in het geheugen: niets
// van een ander wordt stil overschreven en twee keer klikken geeft niets dubbel.

const id = (n: number) => `10000000-0000-4000-8000-${String(n).padStart(12, '0')}`
const LYNN = id(1)
const BO = id(2)
const TAAK = id(3)
const REGIO = testSessie('regio')
const PC = testSessie('clubcomputer')
const lynn: Sessie = { id: LYNN, laag: 'trainer', vestigingen: ['someren'], pt: false }

const mw = (i: string, naam: string) => ({ id: i, user_id: 'u', naam, laag: 'trainer', vestigingen: ['someren'], actief: true })
const taakRij = (o: Record<string, unknown> = {}) => ({
  id: TAAK, user_id: 'u', vestiging: 'someren', titel: 'Dweilen', uitleg: 'Met de blauwe emmer', soort: 'afsluiten', dagen: [1, 2, 3, 4, 5, 6, 7],
  min_per_week: null, indien_nodig: false, moment: 'afsluiten', volgorde: 4, actief: true, ...o,
})

let t: Tabellen
beforeEach(() => {
  t = { pa_medewerkers: [mw(LYNN, 'Lynn'), mw(BO, 'Bo')], pa_taken: [taakRij()], pa_taak_afvink: [], pa_afsluitrondes: [], pa_logboek: [] }
  vi.useFakeTimers({ now: new Date('2026-12-30T12:00:00Z') })
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllEnvs()
})

const doe = (sessie: Sessie, onderdeel: string, actie: string, b: Record<string, unknown>, door = 'Test') =>
  voerUit({ admin: nepSupabase(t), userId: 'u', sessie, door }, onderdeel, { actie, ...b })

describe('taken afvinken', () => {
  const vink = { taakId: TAAK, datum: '2026-12-30' }
  it('het vinkje van een collega blijft staan', async () => {
    await doe(PC, 'taken', 'afvinken', { ...vink, naam: 'Bo', medewerkerId: BO })
    const r = await doe(PC, 'taken', 'afvinken', { ...vink, naam: 'Lynn', medewerkerId: LYNN })
    expect(r).toMatchObject({ ok: true, waarde: { door: 'Bo', alGedaan: true } })
    expect(t.pa_taak_afvink).toHaveLength(1)
  })
  it('met een eigen login telt altijd de eigen naam', async () => {
    const r = await doe(lynn, 'taken', 'afvinken', { ...vink, naam: 'Bo' }, 'Lynn')
    expect(r).toMatchObject({ ok: true, waarde: { door: 'Lynn', medewerkerId: LYNN } })
  })
  it('twee keer weghalen geeft geen fout', async () => {
    await doe(PC, 'taken', 'afvinken', { ...vink, naam: 'Bo' })
    for (let i = 0; i < 2; i++) expect((await doe(PC, 'taken', 'afvinken', { ...vink, gedaan: false }))?.ok).toBe(true)
    expect(t.pa_taak_afvink).toHaveLength(0)
  })
  it('na middernacht hoort de afsluitronde bij de avond ervoor en is de nieuwe dag nog toekomst', async () => {
    vi.setSystemTime(new Date('2026-12-30T23:30:00Z'))
    expect((await doe(PC, 'taken', 'afsluitronde', { vestiging: 'someren', naam: 'Bo' }))?.ok).toBe(true)
    expect(t.pa_afsluitrondes[0]).toMatchObject({ datum: '2026-12-30', open_taken: 1 })
    expect((await doe(PC, 'taken', 'afvinken', { taakId: TAAK, datum: '2026-12-31', naam: 'Bo' }))?.ok).toBe(false)
    vi.setSystemTime(new Date('2026-12-31T03:00:00Z'))
    expect((await doe(PC, 'taken', 'afvinken', { taakId: TAAK, datum: '2026-12-31', naam: 'Bo' }))?.ok).toBe(true)
  })
})

describe('taken beheren', () => {
  const invoer = { vestiging: 'someren', titel: 'Ramen', soort: 'poets', minPerWeek: 2 }
  it('twee keer toevoegen geeft een taak, en hij komt onderaan', async () => {
    expect((await doe(testSessie('clubmanager'), 'taken', 'nieuw', invoer))?.ok).toBe(true)
    t.pa_taken[1].actief = true // de standaard van de kolom in de echte database
    expect((await doe(testSessie('clubmanager'), 'taken', 'nieuw', invoer))?.ok).toBe(false)
    expect(t.pa_taken).toHaveLength(2)
    expect(t.pa_taken[1].volgorde).toBe(5)
  })
  it('wijzigen, en een taak die weg is geeft een melding', async () => {
    expect((await doe(testSessie('clubmanager'), 'taken', 'wijzig', { id: TAAK, ...invoer }))?.ok).toBe(true)
    expect(t.pa_taken[0]).toMatchObject({ titel: 'Ramen', min_per_week: 2 })
    t.pa_taken[0].actief = false
    expect(await doe(REGIO, 'taken', 'wijzig', { id: TAAK, ...invoer })).toMatchObject({ ok: false, fout: expect.stringContaining('bestaat niet meer') })
  })
  it('kopiëren neemt het moment mee en geeft nooit dubbele taken', async () => {
    const kopie = { van: 'someren', naar: ['budel', 'bladel'] }
    expect(await doe(REGIO, 'inrichten', 'takenKopieren', kopie)).toMatchObject({ ok: true, waarde: { vestigingen: 2, overgeslagen: 0, taken: 1 } })
    const budel = t.pa_taken.filter((x) => x.vestiging === 'budel')
    expect(budel).toMatchObject([{ titel: 'Dweilen', moment: 'afsluiten', volgorde: 4 }])
    expect((await doe(REGIO, 'inrichten', 'takenKopieren', kopie))?.ok).toBe(false)
    expect(t.pa_taken).toHaveLength(3)
    expect(new Set(t.pa_taken.map((x) => x.id)).size).toBe(3)
  })
})

describe('Smartcom', () => {
  const P = id(9)
  const inhoud = { id: P, hoofdstuk: 'Klachten', titel: 'Nieuw', inhoud: 'tekst', gepubliceerd: true }
  beforeEach(() => {
    t.pa_protocollen = [{ id: P, user_id: 'u', hoofdstuk: 'Klachten', titel: 'Oud', inhoud: '', versie: 3, gepubliceerd: true, belangrijk: false, volgorde: 1, bijgewerkt_op: 'toen' }]
    t.pa_protocol_gelezen = []
  })
  it('gelezen telt alleen voor de versie die je zag', async () => {
    expect((await doe(PC, 'smartcom', 'gelezen', { id: P, medewerkerId: BO, versie: 2 }))?.ok).toBe(false)
    expect((await doe(PC, 'smartcom', 'gelezen', { id: P, medewerkerId: BO }))?.ok).toBe(false)
    expect(t.pa_protocol_gelezen).toHaveLength(0)
    expect((await doe(PC, 'smartcom', 'gelezen', { id: P, medewerkerId: BO, versie: 3 }))?.ok).toBe(true)
    expect(t.pa_protocol_gelezen).toMatchObject([{ medewerker_id: BO, versie: 3 }])
  })
  it('opslaan als concept haalt niets stil uit Smartcom', async () => {
    expect((await doe(REGIO, 'smartcom', 'wijzig', { ...inhoud, gepubliceerd: false }))?.ok).toBe(false)
    expect(t.pa_protocollen[0]).toMatchObject({ gepubliceerd: true, titel: 'Oud' })
    expect((await doe(REGIO, 'smartcom', 'wijzig', { ...inhoud, gepubliceerd: false, depubliceren: true }))?.ok).toBe(true)
    expect(t.pa_protocollen[0]).toMatchObject({ gepubliceerd: false, titel: 'Nieuw' })
  })
  it('een wijziging van een ander wordt niet overschreven', async () => {
    expect(await doe(REGIO, 'smartcom', 'wijzig', { ...inhoud, bijgewerktOp: 'eerder' })).toMatchObject({ ok: false, fout: expect.stringContaining('net gewijzigd') })
    expect((await doe(REGIO, 'smartcom', 'wijzig', { ...inhoud, bijgewerktOp: 'toen', nieuweVersie: true }))?.ok).toBe(true)
    expect(t.pa_protocollen[0]).toMatchObject({ titel: 'Nieuw', versie: 4 })
  })
})

describe('notities', () => {
  it('een wijziging van een ander wordt niet overschreven', async () => {
    const N = id(10)
    t.pa_notities = [{ id: N, user_id: 'u', plek: 'someren', titel: 'Oud', inhoud: 'van Bo', bijgewerkt_op: 'nieuw' }]
    const b = { id: N, plek: 'someren', titel: 'Mijn', inhoud: 'van mij' }
    expect(await doe(PC, 'notities', 'wijzig', { ...b, bijgewerktOp: 'oud' })).toMatchObject({ ok: false, fout: expect.stringContaining('net gewijzigd') })
    expect(t.pa_notities[0].inhoud).toBe('van Bo')
    expect((await doe(PC, 'notities', 'wijzig', { ...b, bijgewerktOp: 'nieuw' }))?.ok).toBe(true)
    expect(await doe(testSessie('clubmanager'), 'notities', 'weg', { id: id(77) })).toBeNull()
  })
})

describe('clubzaken', () => {
  const zaak = { vestiging: 'someren', soort: 'facilitair', titel: 'Kapot' }
  const rij = (n: number, o: Record<string, unknown> = {}) => ({ id: id(100 + n), user_id: 'u', vestiging: 'someren', soort: 'facilitair', titel: `z${n}`, omschrijving: '', bedrag_cent: null, status: 'open', door: 'x', aangemaakt_op: '2026-12-30T09:00:00Z', ...o })
  it('zonder adres of afzender staat dat in het antwoord, de zaak is wel opgeslagen', async () => {
    vi.stubEnv('PT_MAIL_VAN', '')
    vi.stubEnv('RESEND_API_KEY', '')
    t.pa_clubzaken = []
    expect(await doe(REGIO, 'clubzaken', 'nieuw', zaak)).toMatchObject({ ok: true, waarde: { mail: 'geen-adres' } })
    t.pa_clubzaak_routes = [{ user_id: 'u', soort: 'facilitair', behandelaars: [], emails: ['a@b.nl'] }]
    expect(await doe(REGIO, 'clubzaken', 'nieuw', { ...zaak, titel: 'Lek' })).toMatchObject({ ok: true, waarde: { mail: 'geen-afzender' } })
    expect(t.pa_clubzaken).toHaveLength(2)
  })
  it('hooguit een aantal per club per dag', async () => {
    t.pa_clubzaken = Array.from({ length: MAX_PER_DAG }, (_, i) => rij(i))
    expect((await doe(REGIO, 'clubzaken', 'nieuw', zaak))?.ok).toBe(false)
    expect((await doe(REGIO, 'clubzaken', 'nieuw', { ...zaak, vestiging: 'budel' }))?.ok).toBe(true)
  })
  it('twee keer klikken geeft een zaak', async () => {
    t.pa_clubzaken = [rij(1, { titel: 'Kapot', door: 'Test', aangemaakt_op: '2026-12-30T11:59:58Z' })]
    expect(await doe(REGIO, 'clubzaken', 'nieuw', zaak)).toMatchObject({ ok: true, waarde: { dubbel: true } })
    expect(t.pa_clubzaken).toHaveLength(1)
  })
  it('een afgehandelde zaak kan weer open, en intrekken kan alleen zolang hij open is', async () => {
    t.pa_clubzaken = [rij(1, { status: 'klaar', afgehandeld_door: 'Kane' })]
    expect((await doe(REGIO, 'clubzaken', 'weg', { id: id(101) }))?.ok).toBe(false)
    expect((await doe(REGIO, 'clubzaken', 'status', { id: id(101), status: 'open' }))?.ok).toBe(true)
    expect(t.pa_clubzaken[0]).toMatchObject({ status: 'open', afgehandeld_door: null })
  })
})
