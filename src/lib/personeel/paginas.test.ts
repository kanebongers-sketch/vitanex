import { describe, expect, it, vi } from 'vitest'
import { prerender } from 'react-dom/static'
import type { ReactElement } from 'react'
import type { Sessie } from './afscherming'
import { testSessie } from './club-keuze'
import type { Laag } from './lagen'

// Rendert elke pagina van de personeelsapp met verzonnen gegevens van twee
// clubs en controleert dat er in de ene club niets van de andere staat
// (besluit Kane 29-12-2026: "elke locatie staat los van elkaar").

vi.mock('next/navigation', () => ({
  useSearchParams: () => new URLSearchParams(),
  notFound: () => { throw new Error('404') },
  redirect: (naar: string) => { throw new Error(`NAAR ${naar}`) },
  useRouter: () => ({ push: () => {}, refresh: () => {} }),
}))
const WIE = vi.hoisted((): { sessie: import('./afscherming').Sessie; kane: boolean } => ({ sessie: { laag: 'regio', vestigingen: [], pt: true }, kane: true }))
vi.mock('./toegang', () => ({ eisToegang: async () => ({ naam: 'Test', ptCode: 'test', ...WIE }) }))
vi.mock('@/lib/lifeos/admin', () => ({ lifeosUserId: () => 'u', createLifeosAdminClient: () => ({ from: (tabel: string) => nepQuery(DATA[tabel] ?? []) }) }))

type Rij = Record<string, unknown>

const vandaag = new Date().toLocaleDateString('sv-SE')
const CLUBS = ['budel', 'someren'] as const
const mens = (id: string, naam: string, laag: string, club: string): Rij => ({ id, naam, laag, vestigingen: [club], actief: true })

const DATA: Record<string, Rij[]> = {
  pa_medewerkers: CLUBS.flatMap((c) => [mens(`t-${c}`, `TRAINER-${c}`, 'trainer', c), mens(`m-${c}`, `MANAGER-${c}`, 'clubmanager', c)]),
  pa_diensten: CLUBS.map((c) => ({ id: `d-${c}`, vestiging: c, datum: vandaag, begin: '09:00', eind: '17:00', medewerker_id: `t-${c}`, soort: 'werk', notitie: `DIENST-${c}` })),
  pa_rooster_notities: CLUBS.map((c) => ({ id: `r-${c}`, vestiging: c, datum: vandaag, soort: 'mededeling', tekst: `MEDEDELING-${c}` })),
  pa_notities: [...CLUBS, 'pt'].map((c) => ({ id: `n-${c}`, plek: c, titel: `NOTITIE-${c}`, inhoud: '', bijgewerkt_op: '2026-12-30T10:00:00Z' })),
  pa_clubzaken: CLUBS.map((c) => ({ id: `z-${c}`, vestiging: c, soort: 'inkoop', status: 'open', titel: `ZAAK-${c}`, aangemaakt_op: '2026-12-30T10:00:00Z' })),
  pa_taken: CLUBS.map((c) => ({ id: `k-${c}`, vestiging: c, titel: `TAAK-${c}`, soort: 'dagelijks', dagen: [1, 2, 3, 4, 5, 6, 7], actief: true })),
  pa_afwezigheid: CLUBS.map((c) => ({ id: `a-${c}`, medewerker_id: `t-${c}`, soort: 'ziek', van: vandaag, tot: null, status: 'gemeld', opmerking: `ZIEK-${c}` })),
  pt_klanten: CLUBS.map((c) => ({ id: `tr-${c}`, naam: `KLANT-${c}`, duo_partner: null, locatie: c, abonnement: '1x', startdatum: '2026-01-10', status: 'actief', opgezegd_op: null, persoon_id: `pt-${c}`, prijs_afwijkend: 287, contact: `CONTACT-${c}`, notitie: `NOTITIE-${c}` })),
  crm_personen: CLUBS.map((c) => ({ id: `pt-${c}`, naam: `PTER-${c}` })),
  pa_lesroosters: CLUBS.map((c) => ({ vestiging: c, lessen: [1, 2, 3, 4, 5, 6, 7].map((dag) => ({ dag, begin: '09:00', eind: '09:45', naam: `LES-${c}` })), opgehaald_op: new Date().toISOString(), geprobeerd_op: new Date().toISOString() })),
  pa_protocollen: [{ id: 'p1', hoofdstuk: 'Klachten', titel: 'PROTOCOL', versie: 1, gepubliceerd: true, bijgewerkt_op: '2026-12-30T10:00:00Z' }],
}

/** Een nagemaakte Supabase-query: filtert echt op eq en in, de rest doet niets. */
function nepQuery(rijen: Rij[]): unknown {
  return new Proxy({}, {
    get: (_, naam) => {
      if (naam === 'then') return (klaar: (x: unknown) => void) => klaar({ data: rijen, error: null })
      return (kolom: string, waarde: unknown) => {
        if (naam === 'eq' && kolom !== 'user_id') return nepQuery(rijen.filter((r) => r[kolom] === waarde))
        if (naam === 'in') return nepQuery(rijen.filter((r) => (waarde as unknown[]).includes(r[kolom])))
        return nepQuery(rijen)
      }
    },
  })
}

const PAGINAS = {
  '': () => import('@/app/(hoofd)/testomgeving/[vestiging]/page'),
  rooster: () => import('@/app/(hoofd)/testomgeving/[vestiging]/rooster/page'),
  uren: () => import('@/app/(hoofd)/testomgeving/[vestiging]/uren/page'),
  taken: () => import('@/app/(hoofd)/testomgeving/[vestiging]/taken/page'),
  lessen: () => import('@/app/(hoofd)/testomgeving/[vestiging]/lessen/page'),
  notities: () => import('@/app/(hoofd)/testomgeving/[vestiging]/notities/page'),
  smartcom: () => import('@/app/(hoofd)/testomgeving/[vestiging]/smartcom/page'),
  pt: () => import('@/app/(hoofd)/testomgeving/[vestiging]/pt/page'),
  afwezig: () => import('@/app/(hoofd)/testomgeving/[vestiging]/afwezig/page'),
  clubzaken: () => import('@/app/(hoofd)/testomgeving/[vestiging]/clubzaken/page'),
  team: () => import('@/app/(hoofd)/testomgeving/[vestiging]/team/page'),
  instellingen: () => import('@/app/(hoofd)/testomgeving/[vestiging]/instellingen/page'),
  vestigingen: () => import('@/app/(hoofd)/testomgeving/[vestiging]/vestigingen/page'),
}
type Naam = keyof typeof PAGINAS
const NAMEN = Object.keys(PAGINAS) as Naam[]

type Als = Laag | Sessie
async function toon(naam: Naam, club: string | undefined, { als = 'regio', ...zoek }: { als?: Als } & Record<string, unknown> = {}): Promise<string> {
  WIE.kane = typeof als === 'string'
  WIE.sessie = typeof als === 'string' ? testSessie(als) : als
  const { default: Pagina } = await PAGINAS[naam]()
  const element = await Pagina({ params: Promise.resolve(club === undefined ? {} : { vestiging: club }), searchParams: Promise.resolve(zoek as Record<string, string>) })
  const { prelude } = await prerender(element as ReactElement)
  return new Response(prelude as unknown as BodyInit).text()
}

const VAN = (club: string) => new RegExp(`[A-Z]+-${club}`)

describe('elke pagina', () => {
  for (const naam of NAMEN) {
    it(`${naam || 'vandaag'}: het overzicht en de club openen`, async () => {
      expect(await toon(naam, undefined)).not.toContain('niet geladen')
      expect(await toon(naam, 'budel')).not.toContain('niet geladen')
    })
    it(`${naam || 'vandaag'}: in Budel staat niets van Someren`, async () => {
      expect(await toon(naam, 'budel')).not.toMatch(VAN('someren'))
    })
    it(`${naam || 'vandaag'}: wie bij Someren hoort ziet niets van Budel`, async () => {
      for (const als of ['clubmanager', 'trainer', 'clubcomputer'] as const) {
        await expect(toon(naam, 'budel', { als })).rejects.toThrow('404')
        const html = await toon(naam, 'someren', { als })
        expect(html).not.toMatch(VAN('budel'))
        expect(html).not.toContain('/testomgeving/budel')
      }
    })
  }
})

describe('gegevens van een andere club opvragen', () => {
  it('een notitie, dienst of medewerker uit Someren opent niet in Budel', async () => {
    expect(await toon('notities', 'budel', { notitie: 'n-someren' })).not.toMatch(VAN('someren'))
    expect(await toon('rooster', 'someren', { als: 'clubmanager', plan: 'dienst' })).not.toMatch(VAN('budel'))
    expect(await toon('notities', 'someren', { als: 'clubcomputer', notitie: 'n-budel' })).not.toMatch(VAN('budel'))
    expect(await toon('rooster', 'budel', { dienst: 'd-someren' })).not.toMatch(VAN('someren'))
    expect(await toon('uren', 'someren', { als: 'trainer', wie: 't-budel' })).not.toMatch(VAN('budel'))
    expect(await toon('rooster', 'someren', { als: 'trainer', wie: 't-budel' })).not.toMatch(VAN('budel'))
  })
  it('een trainer ziet uit een andere club alleen de eigen dienst, geen open diensten of mededelingen', async () => {
    const extra: Rij[] = [
      { id: 'x1', vestiging: 'budel', datum: vandaag, begin: '18:00', eind: '20:00', medewerker_id: 't-someren', soort: 'werk', notitie: 'EIGENDIENST' },
      { id: 'x2', vestiging: 'budel', datum: vandaag, begin: '20:00', eind: '22:00', medewerker_id: null, soort: 'werk', notitie: 'OPENDIENST' },
    ]
    const eerder = DATA.pa_diensten
    DATA.pa_diensten = [...eerder, ...extra]
    try {
      const html = await toon('rooster', 'someren', { als: 'trainer', wie: 't-someren' })
      expect(html).toContain('18:00')
      expect(html).not.toContain('22:00')
      expect(html).not.toMatch(VAN('budel'))
    } finally {
      DATA.pa_diensten = eerder
    }
  })
  it('elke laag ziet het poetsrooster als weekoverzicht', async () => {
    const eerder = DATA.pa_taken
    DATA.pa_taken = [{ id: 'poets', vestiging: 'someren', titel: 'POETSTAAK', soort: 'poets', dagen: [], min_per_week: 7, actief: true }]
    try {
      for (const als of ['regio', 'clubmanager', 'trainer', 'clubcomputer'] as const) {
        const kolommen = (html: string) => html.match(/class="pa-dagkop"/g)?.length
        const week = await toon('taken', 'someren', { als, weergave: 'week' })
        expect(week, als).toMatch(/scope="rowgroup"[^>]*><span>Poetsrooster/)
        expect(week, als).toContain('POETSTAAK')
        expect(kolommen(week), als).toBe(7)
        const dag = await toon('taken', 'someren', { als })
        expect(kolommen(dag), als).toBe(1)
        expect(dag, als).toContain('weergave=week')
      }
    } finally {
      DATA.pa_taken = eerder
    }
  })
  it('een notitieboek opent als een vel met de eerste notitie, verwijderen alleen voor de leiding', async () => {
    const vel = await toon('notities', 'someren', { als: 'clubmanager' })
    expect(vel).toContain('>NOTITIE-someren</textarea>')
    expect(vel).toContain('Verwijderen')
    expect(await toon('notities', 'someren', { als: 'clubcomputer' })).not.toContain('Verwijderen')
  })
  it('PT-trajecten: de clubmanager ziet de eigen club zonder bedragen, trainer en clubcomputer niets', async () => {
    const html = await toon('pt', 'someren', { als: 'clubmanager' })
    for (const x of ['KLANT-someren', 'PTER-someren', '1x per week, sinds 10 jan']) expect(html).toContain(x)
    for (const x of ['CONTACT', 'NOTITIE', '287', '310', '€']) expect(html).not.toContain(x)
    for (const als of ['trainer', 'clubcomputer'] as const) expect(await toon('pt', 'someren', { als }), als).not.toMatch(/KLANT-|PTER-|rajecten/)
    expect(await toon('pt', undefined)).not.toContain('KLANT-')
  })
  it('wat de club uitzet verdwijnt uit het menu en van Vandaag, alleen in die club', async () => {
    DATA.pa_vestigingen = [{ vestiging: 'someren', onderdelen_uit: ['notities', 'taken', 'rooster'] }]
    try {
      for (const als of ['clubmanager', 'trainer', 'clubcomputer'] as const) {
        const html = await toon('', 'someren', { als })
        for (const o of ['notities', 'taken', 'rooster']) expect(html, `${als} ${o}`).not.toContain(`/testomgeving/someren/${o}`)
        await expect(toon('notities', 'someren', { als })).rejects.toThrow('NAAR /testomgeving/someren?uit=notities')
      }
      expect(await toon('', 'someren', { als: 'trainer', uit: 'notities' })).toContain('Je clubmanager kan het aanzetten')
      expect(await toon('', 'budel')).toContain('/testomgeving/budel/notities')
      expect(await toon('instellingen', undefined)).toContain('Uit: Rooster, Taken en poetsrooster, Notities')
    } finally {
      delete DATA.pa_vestigingen
    }
  })
  it('groepslessen: elke laag ziet de lessen van de eigen club, op Vandaag en op de eigen pagina', async () => {
    for (const als of ['clubmanager', 'trainer', 'clubcomputer'] as const) {
      expect(await toon('', 'someren', { als }), als).toContain('LES-someren')
      expect(await toon('lessen', 'someren', { als }), als).toContain('LES-someren')
    }
  })
  it('de clubcomputer ziet de hele week en filtert op persoon, zonder ziek of verlof', async () => {
    const eerder = DATA.pa_diensten
    const rij = (id: string, wie: string, notitie: string, soort = 'werk'): Rij => ({ id, vestiging: 'someren', datum: vandaag, begin: '09:00', eind: id === 'm' ? '13:00' : '17:00', medewerker_id: wie, soort, notitie })
    DATA.pa_diensten = [rij('t', 't-someren', 'OPMERKING'), rij('m', 'm-someren', 'x'), rij('z', 'm-someren', 'x', 'ziek')]
    try {
      const als = 'clubcomputer' as const
      const alles = await toon('rooster', 'someren', { als })
      expect(alles.match(/class="pa-dag( |")/g)).toHaveLength(7)
      for (const tekst of ['Volgende', '13:00', '17:00']) expect(alles).toContain(tekst)
      for (const tekst of ['OPMERKING', '(ziek)', 'Ziek</']) expect(alles).not.toContain(tekst)
      const een = await toon('rooster', 'someren', { als, toon: 't-someren' })
      expect(een).toContain('17:00')
      expect(een).not.toContain('13:00')
      expect(await toon('rooster', 'someren', { als, toon: 't-budel' })).toContain('13:00')
    } finally {
      DATA.pa_diensten = eerder
    }
  })
  it('taken: twee tellers op Vandaag en Taken, nooit alles samen, en kiezen bij Instellingen', async () => {
    const eerder = DATA.pa_taken
    const rij = (id: string, soort: string, extra: Rij = {}): Rij => ({ id, vestiging: 'someren', titel: `T-${id}`, soort, dagen: [1, 2, 3, 4, 5, 6, 7], actief: true, ...extra })
    DATA.pa_taken = [rij('a', 'dagelijks'), rij('b', 'afsluiten', { moment: 'afsluiten' }), rij('c', 'poets', { min_per_week: 7 }), rij('d', 'afsluiten', { teller: 'poets' })]
    try {
      const kaal = (html: string) => html.replace(/<!--.*?-->/g, '').replace(/<[^>]+>/g, '|')
      for (const als of ['clubmanager', 'trainer', 'clubcomputer'] as const) for (const naam of ['', 'taken'] as const) {
        const tekst = kaal(await toon(naam, 'someren', { als })).replace(/\|+/g, '|')
        expect(tekst, `${als} ${naam}`).toContain('Dagelijkse taken|0 |van 2|')
        expect(tekst, `${als} ${naam}`).toContain('Poetstaken|0 |van 2|')
        expect(tekst, `${als} ${naam}`).not.toMatch(/van 4/)
      }
      const inst = await toon('instellingen', 'someren', { als: 'clubmanager' })
      for (const x of ['T-a', 'T-c', 'telt mee bij']) expect(inst).toContain(x)
    } finally {
      DATA.pa_taken = eerder
    }
  })
  it('Boschdijk heeft nog geen groepslessen: geen blok op Vandaag, wel uitleg op de pagina', async () => {
    expect(await toon('', 'boschdijk')).not.toContain('Groepslessen vandaag')
    expect(await toon('lessen', 'boschdijk')).toContain('heeft nog geen groepslessen')
  })
  it('de knop om de clubmanager te bellen staat bij de trainer, niet op de clubcomputer', async () => {
    expect(await toon('', 'someren', { als: 'trainer' })).toContain('Ziek? Bel je clubmanager')
    expect(await toon('', 'someren', { als: 'clubcomputer' })).not.toContain('Bel je clubmanager')
  })
  it('zonder club gaat een clubmanager naar de eigen club', async () => {
    await expect(toon('taken', undefined, { als: 'clubmanager' })).rejects.toThrow('NAAR /testomgeving/someren/taken')
  })
})

describe('een echte medewerker', () => {
  const trainer: Sessie = { id: 't-someren', laag: 'trainer', vestigingen: ['someren'], pt: false }
  const collega = mens('t2-someren', 'COLLEGA', 'trainer', 'someren')
  it('ziet nooit "Bekijk als" of een lijst om iemand anders te kiezen', async () => {
    for (const naam of ['', 'rooster', 'uren', 'taken', 'afwezig'] as Naam[]) {
      const html = await toon(naam, 'someren', { als: trainer, wie: 't2-someren' })
      expect(html, naam).not.toContain('Bekijk als')
      expect(html, naam).not.toContain('wie=')
    }
  })
  it('ziet het ziek en verlof van een collega niet', async () => {
    const [mw, af] = [DATA.pa_medewerkers, DATA.pa_afwezigheid]
    DATA.pa_medewerkers = [...mw, collega]
    DATA.pa_afwezigheid = [...af, { id: 'a2', medewerker_id: 't2-someren', soort: 'ziek', van: vandaag, tot: null, status: 'gemeld', opmerking: 'GEHEIM' }]
    try {
      const html = await toon('afwezig', 'someren', { als: trainer, wie: 't2-someren' })
      expect(html).not.toContain('GEHEIM')
      expect(html).not.toContain('COLLEGA')
      expect(await toon('', 'someren', { als: trainer })).not.toContain('GEHEIM')
    } finally {
      DATA.pa_medewerkers = mw
      DATA.pa_afwezigheid = af
    }
  })
  it('ziet in het rooster de diensten en uren van collega s uit de eigen club, niet dat iemand ziek is', async () => {
    const [mw, di] = [DATA.pa_medewerkers, DATA.pa_diensten]
    DATA.pa_medewerkers = [...mw, collega]
    const van = (id: string, o: Rij): Rij => ({ id, vestiging: 'someren', datum: vandaag, medewerker_id: 't2-someren', soort: 'werk', ...o })
    DATA.pa_diensten = [...di, van('c1', { begin: '18:00', eind: '21:30', notitie: 'GEHEIM' }), van('c2', { begin: '06:15', eind: '07:45', soort: 'ziek' })]
    try {
      const html = await toon('rooster', 'someren', { als: trainer })
      expect(html).toContain('COLLEGA')
      expect(html).toContain('21:30')
      expect(html).toContain('3,5')
      expect(html).not.toContain('GEHEIM')
      expect(html).not.toContain('06:15')
      expect(html.toLowerCase()).not.toContain('(ziek)')
      expect(html).not.toMatch(VAN('budel'))
    } finally {
      DATA.pa_medewerkers = mw
      DATA.pa_diensten = di
    }
  })
  it('krijgt een 404 op wat de eigen laag niet ziet', async () => {
    for (const naam of ['clubzaken', 'vestigingen', 'instellingen'] as Naam[]) await expect(toon(naam, 'someren', { als: trainer }), naam).rejects.toThrow('404')
  })
})
