import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { nepSupabase, type Rij, type Tabellen } from '@/lib/lifeos/pt-dashboard/nep-supabase.test-helper'
import type { Sessie } from '../afscherming'
import { voerUit } from '../acties'

// Het echte gedrag van plannen, ruilen, uren en afwezigheid op een database in
// het geheugen. Vandaag is maandag 11 januari 2027, 12:00 in Nederland.

const id = (n: number) => `20000000-0000-4000-8000-${String(n).padStart(12, '0')}`
const [AN, BO, CEES] = [id(1), id(2), id(3)]
const [D1, D2, D3, R1, A1] = [id(11), id(12), id(13), id(21), id(31)]
const u = { user_id: 'u' }
const REGIO: Sessie = { laag: 'regio', vestigingen: [], pt: false }
const MANAGER: Sessie = { laag: 'clubmanager', vestigingen: ['someren'], pt: false }
const trainer = (wie: string): Sessie => ({ laag: 'trainer', id: wie, vestigingen: ['someren'], pt: false })

const dienst = (o: Rij): Rij => ({
  ...u, id: D1, vestiging: 'someren', datum: '2027-01-13', begin: '08:00', eind: '12:00', medewerker_id: AN, soort: 'werk', notitie: null,
  uur_status: 'gepland', gewerkt_begin: null, gewerkt_eind: null, pauze_min: 0, uren_opmerking: null, ...o,
})
const ruil = (o: Rij = {}): Rij => ({ ...u, id: R1, dienst_id: D1, van_medewerker: AN, naar_medewerker: null, status: 'open', opmerking: null, ...o })
const weg = (o: Rij): Rij => ({ ...u, id: A1, medewerker_id: AN, soort: 'ziek', van: '2027-01-12', tot: null, status: 'gemeld', opmerking: null, ...o })

let t: Tabellen
function zet(o: Tabellen) {
  t = {
    pa_medewerkers: [AN, BO, CEES].map((x) => ({ ...u, id: x, laag: 'trainer', vestigingen: x === CEES ? ['someren', 'budel'] : ['someren'], actief: true, naam: x })),
    pa_diensten: [], pa_ruilverzoeken: [], pa_afwezigheid: [], ...o,
  }
}
const doe = (s: Sessie, onderdeel: string, actie: string, b: Rij) => voerUit({ admin: nepSupabase(t), userId: 'u', sessie: s, door: 'Test' }, onderdeel, { actie, ...b })
const vorm = (o: Rij = {}) => ({ vestiging: 'someren', datum: '2027-01-13', begin: '08:00', eind: '12:00', medewerkerId: AN, ...o })
const rij = (x: string) => t.pa_diensten.find((d) => d.id === x)

beforeEach(() => { vi.useFakeTimers({ now: new Date('2027-01-11T11:00:00Z'), toFake: ['Date'] }) })
afterEach(() => { vi.useRealTimers() })

describe('vaste uren', () => {
  it('een dienst met verwerkte uren wijzigt en verdwijnt niet', async () => {
    const uur_status = 'verwerkt'
    zet({ pa_diensten: [dienst({ uur_status, datum: '2027-01-08' })] })
    for (const [actie, b] of [['wijzig', { id: D1, ...vorm({ medewerkerId: BO }) }], ['wijzig', { id: D1, ...vorm({ datum: '2027-01-08', notitie: 'x' }) }], ['verwijder', { id: D1 }]] as const) {
      const uit = await doe(REGIO, 'rooster', actie, b)
      expect(uit?.ok, actie).toBe(false)
      expect(uit && !uit.ok && uit.fout).toContain('terug')
    }
    expect(t.pa_diensten).toEqual([dienst({ uur_status, datum: '2027-01-08' })])
  })
  it('een andere persoon wist de doorgegeven uren, alleen een notitie niet', async () => {
    const door = dienst({ datum: '2027-01-08', uur_status: 'doorgegeven', gewerkt_begin: '08:00', gewerkt_eind: '13:00', pauze_min: 15 })
    zet({ pa_diensten: [{ ...door }] })
    expect((await doe(MANAGER, 'rooster', 'wijzig', { id: D1, ...vorm({ datum: '2027-01-08', notitie: 'sleutel' }) }))?.ok).toBe(true)
    expect(rij(D1)).toMatchObject({ uur_status: 'doorgegeven', gewerkt_eind: '13:00', notitie: 'sleutel' })
    expect(await doe(MANAGER, 'rooster', 'wijzig', { id: D1, ...vorm({ datum: '2027-01-08', medewerkerId: BO }) })).toMatchObject({ ok: true, waarde: { urenTerug: true } })
    expect(rij(D1)).toMatchObject({ uur_status: 'gepland', gewerkt_begin: null, gewerkt_eind: null, pauze_min: 0, medewerker_id: BO })
  })
  it('een dienst die niet bestaat is een fout, geen succes', async () => {
    zet({})
    expect((await doe(REGIO, 'rooster', 'wijzig', { id: D1, ...vorm() }))?.ok).toBe(false)
    expect((await doe(REGIO, 'rooster', 'verwijder', { id: D1 }))?.ok).toBe(false)
    expect((await doe(REGIO, 'uren', 'terug', { id: D1 }))?.ok).toBe(false)
  })
})

describe('bezet', () => {
  it('weigert overlap met een andere club en zegt niet welke', async () => {
    zet({ pa_diensten: [dienst({ vestiging: 'budel', begin: '11:00:00', eind: '15:00:00', medewerker_id: CEES, notitie: 'GEHEIM' })] })
    const uit = await doe(MANAGER, 'rooster', 'nieuw', vorm({ medewerkerId: CEES }))
    expect(uit?.ok).toBe(false)
    expect(JSON.stringify(uit)).not.toMatch(/budel|GEHEIM|11:00|15:00/i)
    expect((await doe(MANAGER, 'rooster', 'nieuw', vorm({ medewerkerId: CEES, eind: '11:00' })))?.ok).toBe(true)
  })
  it('weigert ziek en goedgekeurd verlof, een aanvraag niet; herhalen kijkt elke week', async () => {
    zet({ pa_afwezigheid: [weg({ soort: 'verlof', status: 'aangevraagd', van: '2027-01-20', tot: '2027-01-20' })] })
    expect((await doe(MANAGER, 'rooster', 'nieuw', vorm({ weken: '2' })))?.ok).toBe(true)
    zet({ pa_afwezigheid: [weg({ soort: 'verlof', status: 'goedgekeurd', van: '2027-01-20', tot: '2027-01-20' })] })
    expect((await doe(MANAGER, 'rooster', 'nieuw', vorm({ weken: '1' })))?.ok).toBe(true)
    expect(await doe(MANAGER, 'rooster', 'nieuw', vorm({ weken: '2', begin: '13:00', eind: '15:00' }))).toMatchObject({ ok: false, fout: expect.stringContaining('wo 20 jan') })
    expect(t.pa_diensten).toHaveLength(1)
  })
  it('oppakken kan niet als je dan al werkt, ziek bent of de dienst begonnen is', async () => {
    zet({ pa_diensten: [dienst({ medewerker_id: null }), dienst({ id: D2, vestiging: 'budel', begin: '10:00' }), dienst({ id: D3, medewerker_id: null, datum: '2027-01-11' })] })
    expect((await doe(trainer(AN), 'rooster', 'neem', { id: D1, medewerkerId: AN }))?.ok).toBe(false)
    expect((await doe(trainer(BO), 'rooster', 'neem', { id: D3, medewerkerId: BO }))?.ok).toBe(false)
    expect((await doe(trainer(BO), 'rooster', 'neem', { id: D1, medewerkerId: BO }))?.ok).toBe(true)
    expect((await doe(trainer(CEES), 'rooster', 'neem', { id: D1, medewerkerId: CEES }))?.ok).toBe(false)
    expect(rij(D1)?.medewerker_id).toBe(BO)
  })
  it('een leesfout is nooit een vrije baan', async () => {
    zet({})
    const kapot = { from: (tabel: string) => (tabel === 'pa_afwezigheid' ? kapotte : nepSupabase(t).from(tabel)) }
    const kapotte: unknown = new Proxy({}, { get: (_, n) => (n === 'then' ? (k: (x: unknown) => void) => k({ data: null, error: { message: 'weg' } }) : () => kapotte) })
    const uit = await voerUit({ admin: kapot as never, userId: 'u', sessie: REGIO, door: 'Test' }, 'rooster', { actie: 'nieuw', ...vorm() })
    expect(uit?.ok).toBe(false)
    expect(t.pa_diensten).toHaveLength(0)
  })
})

describe('week kopiëren', () => {
  const kopie = () => doe(MANAGER, 'rooster', 'kopieerWeek', { maandag: '2027-01-11', vestiging: 'someren' })
  it('wie niet kan wordt open, met aantallen', async () => {
    zet({
      pa_diensten: [dienst({}), dienst({ id: D2, medewerker_id: BO }), dienst({ id: D3, medewerker_id: CEES }), dienst({ id: id(14), vestiging: 'budel', medewerker_id: CEES, datum: '2027-01-20' })],
      pa_afwezigheid: [weg({ van: '2027-01-18' })],
    })
    expect(await kopie()).toEqual({ ok: true, waarde: { aantal: 3, afwezig: 1, bezet: 1, overgeslagen: 0 } })
    const nieuw = t.pa_diensten.filter((d) => d.datum === '2027-01-20' && d.vestiging === 'someren')
    expect(nieuw.map((d) => d.medewerker_id)).toEqual([null, BO, null])
  })
  it('een half gevulde week wordt nooit dubbel, ook niet na twee keer klikken', async () => {
    zet({ pa_diensten: [dienst({}), dienst({ id: D2, datum: '2027-01-14' }), dienst({ id: D3, datum: '2027-01-20', medewerker_id: BO })] })
    expect(await kopie()).toMatchObject({ ok: true, waarde: { aantal: 1, overgeslagen: 1 } })
    expect((await kopie())?.ok).toBe(false)
    expect(t.pa_diensten).toHaveLength(4)
  })
})

describe('ruilen', () => {
  it('aanbieden, overnemen en goedkeuren verplaatst de dienst', async () => {
    zet({ pa_diensten: [dienst({})] })
    expect((await doe(trainer(AN), 'rooster', 'ruilAanbieden', { dienstId: D1, medewerkerId: AN, opmerking: 'tandarts' }))?.ok).toBe(true)
    expect((await doe(trainer(AN), 'rooster', 'ruilAanbieden', { dienstId: D1, medewerkerId: AN }))?.ok).toBe(false)
    const r = t.pa_ruilverzoeken[0].id
    expect((await doe(trainer(AN), 'rooster', 'ruilOvernemen', { id: r, medewerkerId: AN }))?.ok).toBe(false)
    expect((await doe(trainer(BO), 'rooster', 'ruilOvernemen', { id: r, medewerkerId: BO }))?.ok).toBe(true)
    expect((await doe(trainer(CEES), 'rooster', 'ruilOvernemen', { id: r, medewerkerId: CEES }))?.ok).toBe(false)
    expect((await doe(MANAGER, 'rooster', 'ruilBeslis', { id: r, goed: true }))?.ok).toBe(true)
    expect(rij(D1)?.medewerker_id).toBe(BO)
    expect((await doe(MANAGER, 'rooster', 'ruilBeslis', { id: r, goed: false }))?.ok).toBe(false)
    expect(t.pa_ruilverzoeken[0].status).toBe('goedgekeurd')
  })
  it('twee managers tegelijk: precies een keer goedgekeurd', async () => {
    zet({ pa_diensten: [dienst({})], pa_ruilverzoeken: [ruil({ status: 'overgenomen', naar_medewerker: BO })] })
    const uit = await Promise.all([doe(MANAGER, 'rooster', 'ruilBeslis', { id: R1, goed: true }), doe(MANAGER, 'rooster', 'ruilBeslis', { id: R1, goed: true })])
    expect(uit.filter((x) => x?.ok)).toHaveLength(1)
    expect(rij(D1)?.medewerker_id).toBe(BO)
  })
  it('vervalt als de aanbieder de dienst niet meer heeft', async () => {
    zet({ pa_diensten: [dienst({ medewerker_id: CEES })], pa_ruilverzoeken: [ruil({ status: 'overgenomen', naar_medewerker: BO })] })
    expect((await doe(MANAGER, 'rooster', 'ruilBeslis', { id: R1, goed: true }))?.ok).toBe(false)
    expect(rij(D1)?.medewerker_id).toBe(CEES)
    zet({ pa_diensten: [dienst({})], pa_ruilverzoeken: [ruil()] })
    await doe(MANAGER, 'rooster', 'wijzig', { id: D1, ...vorm({ medewerkerId: BO }) })
    expect(t.pa_ruilverzoeken[0].status).toBe('ingetrokken')
  })
  it('goedkeuren kan niet als de collega intussen ziek is of de uren vastliggen', async () => {
    zet({ pa_diensten: [dienst({})], pa_ruilverzoeken: [ruil({ status: 'overgenomen', naar_medewerker: BO })], pa_afwezigheid: [weg({ medewerker_id: BO })] })
    expect((await doe(MANAGER, 'rooster', 'ruilBeslis', { id: R1, goed: true }))?.ok).toBe(false)
    zet({ pa_diensten: [dienst({ uur_status: 'verwerkt' })], pa_ruilverzoeken: [ruil({ status: 'overgenomen', naar_medewerker: BO })] })
    expect((await doe(MANAGER, 'rooster', 'ruilBeslis', { id: R1, goed: true }))?.ok).toBe(false)
    expect(rij(D1)?.medewerker_id).toBe(AN)
  })
})

describe('uren', () => {
  const tijden = { begin: '08:00', eind: '12:30', pauzeMin: 0 }
  it('voor de 16e ook de dagen die nog komen in deze periode, niet die van de volgende', async () => {
    zet({ pa_diensten: [dienst({ datum: '2027-01-19' }), dienst({ id: D2, datum: '2027-01-11' }), dienst({ id: D3, datum: '2027-01-21' })] })
    expect((await doe(trainer(AN), 'uren', 'doorgeven', { id: D1, ...tijden }))?.ok).toBe(true)
    expect((await doe(trainer(AN), 'uren', 'doorgeven', { id: D2, ...tijden }))?.ok).toBe(true)
    expect((await doe(trainer(AN), 'uren', 'doorgeven', { id: D3, ...tijden }))?.ok).toBe(false)
  })
  it('zonder goedkeuring: verbeteren kan tot het verwerkt is, en alleen wat in de export stond gaat mee', async () => {
    zet({ pa_diensten: [dienst({ datum: '2027-01-08' })] })
    const verwerk = (gezienOp?: string) => doe(REGIO, 'uren', 'verwerkt', { ids: [D1], gezienOp })
    expect((await doe(trainer(AN), 'uren', 'doorgeven', { id: D1, ...tijden }))?.ok).toBe(true)
    for (const actie of ['goedkeuren', 'terugsturen']) expect(await doe(MANAGER, 'uren', actie, { id: D1, ids: [D1], reden: 'x' })).toBeNull()
    expect((await verwerk())?.ok).toBe(false)
    expect((await verwerk('2027-01-11T10:59:00Z'))?.ok).toBe(false)
    expect((await doe(trainer(AN), 'uren', 'doorgeven', { id: D1, ...tijden, pauzeMin: 30 }))?.ok).toBe(true)
    expect(await verwerk('2027-01-11T11:00:00Z')).toMatchObject({ ok: true, waarde: { aantal: 1 } })
    expect((await doe(trainer(AN), 'uren', 'doorgeven', { id: D1, ...tijden }))?.ok).toBe(false)
    expect(rij(D1)).toMatchObject({ uur_status: 'verwerkt', pauze_min: 30 })
  })
  it('verwerkt terugzetten doet alleen de regiomanager; meer dan 500 wordt niet stil afgekapt', async () => {
    zet({ pa_diensten: [dienst({ datum: '2027-01-08', uur_status: 'verwerkt' })] })
    expect(await doe(MANAGER, 'uren', 'terug', { id: D1 })).toBeNull()
    expect((await doe(REGIO, 'uren', 'terug', { id: D1 }))?.ok).toBe(true)
    expect(rij(D1)?.uur_status).toBe('doorgegeven')
    expect((await doe(REGIO, 'uren', 'verwerkt', { ids: Array.from({ length: 501 }, (_, i) => id(i + 100)), gezienOp: '2027-01-11T11:00:00Z' }))?.ok).toBe(false)
  })
  it('vooraf doorgegeven uren houden een ruil niet tegen en gaan niet mee naar de collega', async () => {
    zet({ pa_diensten: [dienst({ uur_status: 'doorgegeven', gewerkt_begin: '08:00', gewerkt_eind: '12:00' })], pa_ruilverzoeken: [ruil({ status: 'overgenomen', naar_medewerker: BO })] })
    expect((await doe(MANAGER, 'rooster', 'ruilBeslis', { id: R1, goed: true }))?.ok).toBe(true)
    expect(rij(D1)).toMatchObject({ medewerker_id: BO, uur_status: 'gepland', gewerkt_begin: null })
  })
})

describe('ziek en verlof', () => {
  it('ziek zonder einddatum opent alle diensten vanaf die dag, ook vooraf doorgegeven, behalve wat vandaag al gewerkt is, en laat ruilen vervallen', async () => {
    zet({
      pa_diensten: [dienst({ datum: '2027-01-11' }), dienst({ id: D2, datum: '2027-01-12' }), dienst({ id: D3, datum: '2027-03-01' }), dienst({ id: id(14), datum: '2027-01-12', uur_status: 'doorgegeven', gewerkt_begin: '08:00' }), dienst({ id: id(15), datum: '2027-01-11', uur_status: 'doorgegeven' })],
      pa_ruilverzoeken: [ruil({ dienst_id: D3 })],
    })
    expect(await doe(MANAGER, 'afwezig', 'melden', { medewerkerId: AN, soort: 'ziek', van: '2027-01-11', tot: null })).toEqual({ ok: true, waarde: { open: 4 } })
    expect(t.pa_diensten.map((d) => d.medewerker_id)).toEqual([null, null, null, null, AN])
    expect(t.pa_ruilverzoeken[0].status).toBe('ingetrokken')
    expect((await doe(MANAGER, 'afwezig', 'melden', { medewerkerId: AN, soort: 'ziek', van: '2027-01-14', tot: null }))?.ok).toBe(false)
  })
  it('beter vanaf vrijdag: donderdag nog ziek, vrijdag weer te plannen', async () => {
    zet({ pa_afwezigheid: [weg({})] })
    expect((await doe(MANAGER, 'afwezig', 'beter', { id: A1, datum: '2027-01-11' }))?.ok).toBe(false)
    expect((await doe(MANAGER, 'afwezig', 'beter', { id: A1, datum: '2027-01-15' }))?.ok).toBe(true)
    expect(t.pa_afwezigheid[0]).toMatchObject({ status: 'beter', tot: '2027-01-14' })
    expect((await doe(MANAGER, 'afwezig', 'beter', { id: A1, datum: '2027-01-15' }))?.ok).toBe(false)
    expect((await doe(MANAGER, 'rooster', 'nieuw', vorm({ datum: '2027-01-14' })))?.ok).toBe(false)
    expect((await doe(MANAGER, 'rooster', 'nieuw', vorm({ datum: '2027-01-15' })))?.ok).toBe(true)
  })
  it('verlof intrekken kan tot het besluit, daarna annuleert de leiding', async () => {
    zet({ pa_afwezigheid: [weg({ soort: 'verlof', status: 'aangevraagd', tot: '2027-01-13' })], pa_diensten: [dienst({})] })
    expect(await doe(MANAGER, 'afwezig', 'beslis', { id: A1, goed: true })).toEqual({ ok: true, waarde: { open: 1 } })
    expect((await doe(MANAGER, 'afwezig', 'beslis', { id: A1, goed: false }))?.ok).toBe(false)
    expect((await doe(trainer(AN), 'afwezig', 'intrekken', { id: A1 }))?.ok).toBe(false)
    expect(await doe(trainer(AN), 'afwezig', 'annuleer', { id: A1 })).toBeNull()
    expect((await doe(MANAGER, 'afwezig', 'annuleer', { id: A1 }))?.ok).toBe(true)
    expect((await doe(MANAGER, 'rooster', 'neem', { id: D1, medewerkerId: AN }))?.ok).toBe(true)
  })
  it('een foute ziekmelding is helemaal weg, verlof kan zo niet weg', async () => {
    zet({ pa_afwezigheid: [weg({}), weg({ id: id(32), soort: 'verlof', status: 'goedgekeurd', tot: '2027-01-13' })] })
    expect((await doe(MANAGER, 'afwezig', 'ziekWeg', { id: id(32) }))?.ok).toBe(false)
    expect((await doe(MANAGER, 'afwezig', 'ziekWeg', { id: A1 }))?.ok).toBe(true)
    expect(t.pa_afwezigheid).toHaveLength(1)
  })
})
