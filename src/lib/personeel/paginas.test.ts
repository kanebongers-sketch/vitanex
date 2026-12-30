import { describe, expect, it, vi } from 'vitest'
import { prerender } from 'react-dom/static'
import type { ReactElement } from 'react'

// Rendert elke pagina van de personeelsapp met verzonnen gegevens van twee
// clubs en controleert dat er in de ene club niets van de andere staat
// (besluit Kane 29-12-2026: "elke locatie staat los van elkaar").

vi.mock('next/navigation', () => ({
  notFound: () => { throw new Error('404') },
  redirect: (naar: string) => { throw new Error(`NAAR ${naar}`) },
  useRouter: () => ({ push: () => {}, refresh: () => {} }),
}))
vi.mock('./toegang', () => ({ eisTestToegang: async () => ({ naam: 'Test', ptCode: 'test' }) }))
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
  notities: () => import('@/app/(hoofd)/testomgeving/[vestiging]/notities/page'),
  smartcom: () => import('@/app/(hoofd)/testomgeving/[vestiging]/smartcom/page'),
  pt: () => import('@/app/(hoofd)/testomgeving/[vestiging]/pt/page'),
  afwezig: () => import('@/app/(hoofd)/testomgeving/[vestiging]/afwezig/page'),
  clubzaken: () => import('@/app/(hoofd)/testomgeving/[vestiging]/clubzaken/page'),
  team: () => import('@/app/(hoofd)/testomgeving/[vestiging]/team/page'),
  vestigingen: () => import('@/app/(hoofd)/testomgeving/[vestiging]/vestigingen/page'),
}
type Naam = keyof typeof PAGINAS
const NAMEN = Object.keys(PAGINAS) as Naam[]

async function toon(naam: Naam, club: string | undefined, zoek: Record<string, string> = {}): Promise<string> {
  const { default: Pagina } = await PAGINAS[naam]()
  const element = await Pagina({ params: Promise.resolve(club === undefined ? {} : { vestiging: club }), searchParams: Promise.resolve(zoek) })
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
      for (const als of ['clubmanager', 'trainer', 'clubcomputer']) {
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
  it('zonder club gaat een clubmanager naar de eigen club', async () => {
    await expect(toon('taken', undefined, { als: 'clubmanager' })).rejects.toThrow('NAAR /testomgeving/someren/taken?als=clubmanager')
  })
})
