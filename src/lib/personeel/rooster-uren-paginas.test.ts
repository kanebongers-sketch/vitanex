import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { prerender } from 'react-dom/static'
import type { ReactElement } from 'react'
import { nepSupabase, type Rij, type Tabellen } from '@/lib/lifeos/pt-dashboard/nep-supabase.test-helper'
import type { Sessie } from './afscherming'

// Rooster, uren en ziek en verlof zoals iemand ze ziet: welke knoppen er staan
// en wat er juist niet in de pagina mag. Vandaag is maandag 11 januari 2027, 12:00.

vi.mock('next/navigation', () => ({
  notFound: () => { throw new Error('404') },
  redirect: (naar: string) => { throw new Error(`NAAR ${naar}`) },
  useRouter: () => ({ push: () => {}, refresh: () => {} }),
}))
const WIE = vi.hoisted((): { sessie: import('./afscherming').Sessie; kane: boolean; t: Record<string, Record<string, unknown>[]> } => ({ sessie: { laag: 'regio', vestigingen: [], pt: true }, kane: false, t: {} }))
vi.mock('./toegang', () => ({ eisToegang: async () => ({ naam: 'Test', ptCode: 'test', sessie: WIE.sessie, kane: WIE.kane }) }))
vi.mock('@/lib/lifeos/admin', () => ({ lifeosUserId: () => 'u', createLifeosAdminClient: () => metOr(nepSupabase(WIE.t)) }))

/** De nep-database kent geen `or`; die filtert alleen oude meldingen weg, dus overslaan is veilig. */
function metOr(q: object): object {
  return new Proxy(q, {
    get(doel, naam) {
      if (naam === 'or') return () => metOr(doel)
      const v: unknown = Reflect.get(doel, naam)
      if (typeof v !== 'function') return v
      return (...a: unknown[]) => {
        const uit: unknown = v.apply(doel, a)
        return naam !== 'then' && typeof uit === 'object' && uit !== null ? metOr(uit) : uit
      }
    },
  })
}

const PAGINAS = {
  rooster: () => import('@/app/(hoofd)/testomgeving/[vestiging]/rooster/page'),
  uren: () => import('@/app/(hoofd)/testomgeving/[vestiging]/uren/page'),
  afwezig: () => import('@/app/(hoofd)/testomgeving/[vestiging]/afwezig/page'),
}
const u = { user_id: 'u' }
const mens = (id: string, naam: string, o: Rij = {}): Rij => ({ ...u, id, naam, laag: 'trainer', vestigingen: ['someren'], actief: true, ...o })
const dienst = (id: string, datum: string, medewerker_id: string | null, o: Rij = {}): Rij => ({
  ...u, id, vestiging: 'someren', datum, begin: '08:00:00', eind: '12:00:00', medewerker_id, soort: 'werk', notitie: null,
  uur_status: 'gepland', gewerkt_begin: null, gewerkt_eind: null, pauze_min: 0, uren_opmerking: null, ...o,
})
const DATA = (): Tabellen => ({
  pa_medewerkers: [mens('an', 'Anna'), mens('bo', 'Bram', { telefoon: null }), mens('oud', 'Olga', { actief: false }), mens('ma', 'Mieke', { laag: 'clubmanager', telefoon: '0600000000' })],
  pa_diensten: [
    dienst('d1', '2027-01-08', 'an', { uur_status: 'doorgegeven', gewerkt_begin: '08:00', gewerkt_eind: '13:00' }),
    dienst('d2', '2027-01-07', 'an', { uur_status: 'doorgegeven', gewerkt_begin: '08:00', gewerkt_eind: '12:00' }),
    dienst('d3', '2027-01-06', 'oud', { uur_status: 'verwerkt' }),
    dienst('d4', '2027-01-05', 'an'),
    dienst('d5', '2027-01-13', 'an'), dienst('d6', '2027-01-14', 'an'), dienst('d7', '2027-01-15', 'bo'), dienst('d8', '2027-01-16', null),
    dienst('d9', '2027-01-11', 'an', { uur_status: 'verwerkt' }),
  ],
  pa_rooster_notities: [{ ...u, id: 'n1', vestiging: 'someren', datum: '2027-01-12', van: null, tot: null, soort: 'mededeling', medewerker_id: null, tekst: 'Onderhoud apparaten' }],
  pa_ruilverzoeken: [
    { ...u, id: 'r1', dienst_id: 'd5', van_medewerker: 'an', naar_medewerker: null, status: 'open', opmerking: 'Tandarts', aangemaakt_op: '1' },
    { ...u, id: 'r2', dienst_id: 'd7', van_medewerker: 'bo', naar_medewerker: null, status: 'open', opmerking: null, aangemaakt_op: '2' },
    { ...u, id: 'r3', dienst_id: 'd6', van_medewerker: 'bo', naar_medewerker: 'an', status: 'overgenomen', opmerking: 'VERVALLEN', aangemaakt_op: '3' },
  ],
  pa_afwezigheid: [
    { ...u, id: 'a1', medewerker_id: 'bo', soort: 'ziek', van: '2027-01-10', tot: null, status: 'gemeld', opmerking: 'RUG', behandeld_door: 'Mieke' },
    { ...u, id: 'a2', medewerker_id: 'an', soort: 'verlof', van: '2027-02-01', tot: '2027-02-05', status: 'aangevraagd', opmerking: 'Skiën', behandeld_door: null },
  ],
})
const TRAINER: Sessie = { id: 'an', laag: 'trainer', vestigingen: ['someren'], pt: false }
const MANAGER: Sessie = { id: 'ma', laag: 'clubmanager', vestigingen: ['someren'], pt: false }
const COMPUTER: Sessie = { laag: 'clubcomputer', vestigingen: ['someren'], pt: false }
const REGIO: Sessie = { laag: 'regio', vestigingen: [], pt: true }

async function toon(naam: keyof typeof PAGINAS, sessie: Sessie, zoek: Record<string, string> = {}, club: string | undefined = 'someren'): Promise<string> {
  WIE.sessie = sessie
  const { default: Pagina } = await PAGINAS[naam]()
  const element = await Pagina({ params: Promise.resolve(club ? { vestiging: club } : {}), searchParams: Promise.resolve(zoek) })
  const { prelude } = await prerender(element as ReactElement)
  const html = (await new Response(prelude as unknown as BodyInit).text()).replaceAll('<!-- -->', '')
  return html
}

beforeEach(() => {
  vi.useFakeTimers({ now: new Date('2027-01-11T11:00:00Z'), toFake: ['Date'] })
  WIE.t = DATA()
})
afterEach(() => { vi.useRealTimers() })

describe('rooster', () => {
  it('trainer: ruilen met de eigen diensten, geen ziek van collega s en geen vervallen aanbod', async () => {
    const html = await toon('rooster', TRAINER)
    for (const x of ['Intrekken', 'Overnemen', 'Tandarts', 'Oppakken', 'wo 13 jan']) expect(html).toContain(x)
    for (const x of ['VERVALLEN', 'Ziek of verlof', 'RUG', 'Goedkeuren', 'Dienst toevoegen']) expect(html).not.toContain(x)
  })
  it('clubmanager: telt wie ziek is, beslist over ruilen en haalt een mededeling weg', async () => {
    const html = await toon('rooster', MANAGER)
    expect(html).toMatch(/Ziek of verlof<\/p><p class="ptd-getal">1</)
    for (const x of ['Bram zoekt iemand', 'Mededelingen deze week', 'Verwijderen', 'Week kopiëren', 'Bekijken']) expect(html).toContain(x)
    expect(html).not.toContain('RUG')
  })
  it('een dienst met verwerkte uren opent zonder opslaan of verwijderen', async () => {
    const vast = await toon('rooster', MANAGER, { dienst: 'd9' })
    expect(vast).toContain('ligt de dienst vast')
    expect(vast).not.toContain('Opslaan')
    expect(vast).not.toContain('Verwijderen')
    expect(await toon('rooster', MANAGER, { dienst: 'd5' })).toContain('Opslaan')
  })
  it('de clubcomputer ziet wie er is ingepland, maar niet wie ziek is, en geen ruilen of uren per persoon', async () => {
    // Bram is ziek gemeld, zijn dienst van de 15e staat nog gewoon in het rooster.
    const html = await toon('rooster', COMPUTER)
    expect(html).toContain('Bram')
    for (const x of [/\(ziek\)|\(verlof\)|>Ziek<|Ziek of verlof/, /pa-(blok|dienst)--afwezig/, 'RUG', 'Ruilen', 'Uren ingepland']) expect(html).not.toMatch(x)
  })
})

describe('uren', () => {
  it('trainer: doorgeven is klaar, ook voor de dagen tot en met de 20e; verwerkt alleen lezen', async () => {
    const html = await toon('uren', TRAINER)
    for (const x of ['uiterlijk za 16 jan', 'Nog doorgeven', 'Doorgegeven', 'Verwerkt']) expect(html).toContain(x)
    // d1, d2, d4, d5 en d6; d9 is verwerkt.
    expect(html.match(/name="begin"/g)).toHaveLength(5)
    expect(html).not.toMatch(/goedkeur|goedgekeurd|terugsturen/i)
  })
  it('clubmanager: wie nog moet en namens iemand invoeren, zonder goedkeuren of geplande tijden', async () => {
    const html = await toon('uren', MANAGER)
    for (const x of ['Per medewerker', 'Compleet', 'Verbeteren', 'Namens iemand invoeren', 'Olga']) expect(html).toContain(x)
    for (const x of ['Onbekend', 'Exporteren', 'Terugzetten']) expect(html).not.toContain(x)
    expect(html).not.toMatch(/goedkeur|goedgekeurd|terugsturen|gepland \d/i)
  })
  it('regio: exporteren blijft als alles verwerkt is', async () => {
    WIE.t.pa_diensten = WIE.t.pa_diensten.filter((d) => d.id === 'd3')
    const html = await toon('uren', REGIO)
    expect(html).toContain('Exporteren')
    expect(html).toContain('Terugzetten')
    expect(html).not.toContain('Markeer als verwerkt')
  })
  it('na de 16e staat wat ontbreekt op te laat', async () => {
    vi.setSystemTime(new Date('2027-01-17T11:00:00Z'))
    expect(await toon('uren', MANAGER)).toContain('Te laat, nog')
    expect(await toon('uren', TRAINER)).toContain('Te laat, geef nu door')
  })
})

describe('ziek en verlof', () => {
  it('trainer: bellen bij ziek, geen ziekmeldknop, eigen aanvraag intrekken', async () => {
    const html = await toon('afwezig', TRAINER)
    for (const x of ['tel:', 'Intrekken', 'Skiën']) expect(html).toContain(x)
    for (const x of ['RUG', 'Bram', 'Kies een medewerker', 'Beter melden', 'value="ziek"', 'Ziek melden</button']) expect(html).not.toContain(x)
  })
  it('clubmanager: beter melden, weghalen, besluiten en de opmerking', async () => {
    const html = await toon('afwezig', MANAGER)
    for (const x of ['Weer beter vanaf', 'Klopt niet, weghalen', 'Goedkeuren', 'Afwijzen', 'RUG', 'Kies een medewerker']) expect(html).toContain(x)
  })
})
