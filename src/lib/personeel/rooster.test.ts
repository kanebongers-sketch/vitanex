import { describe, expect, test } from 'vitest'
import { bezetting, overlapt, perDag, urenPerMedewerker, urenTekst, weekCijfers, zichtbaar, type WeekDienst } from './rooster'
import { vestigingVanClubSlug, leesVestiging } from './vestigingen'

const d = (o: Partial<WeekDienst>): WeekDienst => ({
  id: Math.random().toString(36).slice(2),
  vestiging: 'budel',
  datum: '2026-12-28',
  begin: '08:00',
  eind: '14:00',
  medewerkerId: 'a',
  status: 'gepland',
  uursoort: 'werk',
  notitie: null,
  demo: true,
  ...o,
})

const week = [
  d({ medewerkerId: 'a' }),
  d({ medewerkerId: 'b', vestiging: 'eersel', begin: '14:00', eind: '23:00' }),
  d({ medewerkerId: null, datum: '2026-12-29' }),
  d({ medewerkerId: null, vestiging: 'eersel' }),
  d({ medewerkerId: 'a', datum: '2026-12-30', status: 'ziek', uursoort: 'ziek' }),
  d({ medewerkerId: 'c', datum: '2027-01-02', vestiging: 'tongelre' }),
]

describe('zichtbaar per laag', () => {
  const vandaag = '2026-12-28'
  test('regio ziet alles of een vestiging', () => {
    expect(zichtbaar(week, { laag: 'regio', vestiging: null, medewerkerId: null, vandaag })).toHaveLength(6)
    expect(zichtbaar(week, { laag: 'regio', vestiging: 'eersel', medewerkerId: null, vandaag })).toHaveLength(2)
  })
  test('clubmanager zonder vestiging ziet niets', () => {
    expect(zichtbaar(week, { laag: 'clubmanager', vestiging: null, medewerkerId: null, vandaag })).toEqual([])
    expect(zichtbaar(week, { laag: 'clubmanager', vestiging: 'budel', medewerkerId: null, vandaag })).toHaveLength(3)
  })
  test('trainer: open diensten van de eigen clubs, ook zonder eigen dienst daar', () => {
    const k = { laag: 'trainer' as const, vestiging: null, medewerkerId: 'nieuw', vandaag }
    expect(zichtbaar(week, { ...k, clubs: ['eersel'] }).map((x) => x.vestiging)).toEqual(['eersel'])
    expect(zichtbaar(week, { ...k, clubs: [] })).toEqual([])
  })
  test('trainer zonder geopende club: alleen eigen en open diensten', () => {
    const z = zichtbaar(week, { laag: 'trainer', vestiging: null, medewerkerId: 'a', clubs: ['budel'], vandaag })
    expect(z.every((x) => x.medewerkerId === 'a' || (x.medewerkerId === null && x.vestiging === 'budel'))).toBe(true)
    expect(z).toHaveLength(3)
    expect(zichtbaar(week, { laag: 'trainer', vestiging: null, medewerkerId: null, vandaag })).toEqual([])
  })
  test('trainer: het hele rooster van de eigen club, ook van collega s', () => {
    const k = { laag: 'trainer' as const, medewerkerId: 'a', vandaag }
    const lijst = [
      d({ id: 'eigen', notitie: 'mijn' }), d({ id: 'collega', medewerkerId: 'b', notitie: 'PRIVE' }), d({ id: 'open', medewerkerId: null }),
      d({ id: 'ziek', medewerkerId: 'b', status: 'ziek' }), d({ id: 'verlof', medewerkerId: 'b', uursoort: 'verlof' }), d({ id: 'eigenZiek', uursoort: 'ziek' }),
      d({ id: 'elders', medewerkerId: 'c', vestiging: 'eersel' }), d({ id: 'eigenElders', vestiging: 'eersel' }), d({ id: 'openElders', medewerkerId: null, vestiging: 'eersel' }),
    ]
    const ids = (x: WeekDienst[]) => x.map((y) => y.id)
    const z = zichtbaar(lijst, { ...k, vestiging: 'budel', clubs: ['budel'] })
    expect(ids(z)).toEqual(['eigen', 'collega', 'open', 'eigenZiek', 'eigenElders'])
    expect(z.map((x) => x.notitie)).toEqual(['mijn', null, null, null, null])
    // Een club waar die niet werkt: niets van collega's, ook niet als die open zou staan.
    expect(ids(zichtbaar(lijst, { ...k, vestiging: 'eersel', clubs: ['budel'] }))).toEqual(['eigen', 'open', 'eigenZiek', 'eigenElders'])
  })
  test('clubcomputer: de hele week van de eigen club, zonder ziek, verlof en opmerkingen', () => {
    const lijst = [d({ id: 'nu', notitie: 'PRIVE' }), d({ id: 'later', datum: '2027-01-03' }), d({ id: 'open', medewerkerId: null }), d({ id: 'ziek', status: 'ziek' }), d({ id: 'verlof', uursoort: 'verlof' }), d({ id: 'elders', vestiging: 'eersel' })]
    const z = zichtbaar(lijst, { laag: 'clubcomputer', vestiging: 'budel', medewerkerId: null, vandaag })
    expect(z.map((x) => x.id)).toEqual(['nu', 'later', 'open'])
    expect(z.every((x) => x.notitie === null)).toBe(true)
  })
})

describe('overlapt', () => {
  test('aansluitend is geen overlap, een minuut wel', () => {
    expect(overlapt({ begin: '08:00', eind: '12:00' }, { begin: '12:00', eind: '16:00' })).toBe(false)
    expect(overlapt({ begin: '08:00', eind: '12:01' }, { begin: '12:00', eind: '16:00' })).toBe(true)
    expect(overlapt({ begin: '09:00', eind: '10:00' }, { begin: '08:00', eind: '16:00' })).toBe(true)
  })
})

describe('cijfers', () => {
  test('weekCijfers telt open, afwezig en uren apart', () => {
    expect(weekCijfers(week)).toEqual({ diensten: 6, open: 2, afwezig: 1, minuten: 6 * 60 + 9 * 60 + 6 * 60 })
  })
  test('perDag sorteert op begintijd en laat lege dagen staan', () => {
    const m = perDag([d({ begin: '14:00', eind: '18:00' }), d({ begin: '06:00', eind: '10:00' })], ['2026-12-28', '2026-12-29'])
    expect(m.get('2026-12-28')?.map((x) => x.begin)).toEqual(['06:00', '14:00'])
    expect(m.get('2026-12-29')).toEqual([])
  })
  test('bezetting per vestiging en dag, ziek telt niet', () => {
    const b = bezetting(week, ['budel', 'eersel'], ['2026-12-28', '2026-12-29', '2026-12-30'])
    expect(b.get('budel')).toEqual([{ diensten: 1, open: 0 }, { diensten: 0, open: 1 }, { diensten: 0, open: 0 }])
    expect(b.get('eersel')?.[0]).toEqual({ diensten: 1, open: 1 })
  })
  test('uren per medewerker zonder open en ziek', () => {
    expect(urenPerMedewerker(week)).toEqual([
      { medewerkerId: 'b', minuten: 540, diensten: 1 },
      { medewerkerId: 'a', minuten: 360, diensten: 1 },
      { medewerkerId: 'c', minuten: 360, diensten: 1 },
    ])
    expect(urenTekst(450)).toBe('7,5')
    expect(urenTekst(480)).toBe('8')
  })
})

describe('vestigingen in AI Your Gym', () => {
  test('sleutels van Eindhoven', () => {
    expect(vestigingVanClubSlug('eindhoven_tongelre')).toBe('tongelre')
    expect(vestigingVanClubSlug('onbekend')).toBeNull()
    expect(leesVestiging(['bladel'])).toBe('bladel')
    expect(leesVestiging('x')).toBeNull()
  })
})

describe('notities', () => {
  test('trainer ziet notities van zijn vestigingen, niet die voor een collega', async () => {
    const { zichtbareNotities } = await import('./rooster')
    const n = (o: object) => ({ id: 'n', vestiging: 'budel' as const, datum: '2026-12-28', van: null, tot: null, soort: 'mededeling' as const, medewerkerId: null, tekst: 'x', ...o })
    const lijst = [n({ id: '1' }), n({ id: '2', medewerkerId: 'b' }), n({ id: '3', vestiging: 'bladel' })]
    const k = { laag: 'trainer' as const, vestiging: null, medewerkerId: 'a', clubs: ['budel' as const], vandaag: '2026-12-28' }
    expect(zichtbareNotities(lijst, k).map((x) => x.id)).toEqual(['1'])
    expect(zichtbareNotities(lijst, { ...k, laag: 'clubmanager', vestiging: null })).toEqual([])
    expect(zichtbareNotities(lijst, { ...k, laag: 'clubcomputer', vestiging: 'budel' }).map((x) => x.id)).toEqual(['1'])
  })
})
