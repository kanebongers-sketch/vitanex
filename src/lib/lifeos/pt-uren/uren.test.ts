import { describe, expect, test } from 'vitest'
import { dienstTotalen, clubVanLocatie, leesPeriode, leesTitel, nietInApp, zelfdeKlant, magDoorgeven, standaardDeadline, leesDeadline, doorgeefStand, periodeVan, periodeVerschuif, urenOverzicht, urenTekst, aantalKlanten, type AgendaRegel } from './uren'

const TRAINERS = [
  { id: 'amey', naam: 'Amey Jansen' },
  { id: 'kane', naam: 'Kane' },
  { id: 'iris', naam: 'Iris de Vries' },
]

function regel(titel: string, datum = '2027-01-05', van: string | null = '14:00', tot: string | null = '15:00', minuten = 60): AgendaRegel {
  return { id: `${titel}-${datum}-${van}`, titel, datum, van, tot, minuten }
}

describe('periode van de 21e tot en met de 20e', () => {
  test('dag 21 en later begint een nieuwe periode', () => {
    expect(periodeVan('2026-12-26')).toEqual({ van: '2026-12-21', tot: '2027-01-20' })
    expect(periodeVan('2026-12-21')).toEqual({ van: '2026-12-21', tot: '2027-01-20' })
    expect(periodeVan('2026-12-20')).toEqual({ van: '2026-11-21', tot: '2026-12-20' })
    expect(periodeVan('2027-01-05')).toEqual({ van: '2026-12-21', tot: '2027-01-20' })
  })

  test('verschuiven over de jaargrens', () => {
    expect(periodeVerschuif({ van: '2026-12-21', tot: '2027-01-20' }, -1)).toEqual({ van: '2026-11-21', tot: '2026-12-20' })
    expect(periodeVerschuif({ van: '2026-12-21', tot: '2027-01-20' }, 1)).toEqual({ van: '2027-01-21', tot: '2027-02-20' })
  })

  test('uit de URL: ongeldig of toekomst wordt de huidige periode', () => {
    expect(leesPeriode('2026-11-21', '2026-12-26').van).toBe('2026-11-21')
    expect(leesPeriode('2027-03-21', '2026-12-26').van).toBe('2026-12-21')
    expect(leesPeriode('2026-11-20', '2026-12-26').van).toBe('2026-12-21')
    expect(leesPeriode(undefined, '2026-12-26').van).toBe('2026-12-21')
  })

  test('deadline: standaard de 16e van de maand waarin de periode afloopt', () => {
    expect(standaardDeadline({ van: '2026-12-21', tot: '2027-01-20' })).toBe('2027-01-16')
    expect(standaardDeadline({ van: '2027-01-21', tot: '2027-02-20' })).toBe('2027-02-16')
  })

  test('een eigen deadline moet in of vlak na de periode liggen', () => {
    const p = { van: '2026-12-21', tot: '2027-01-20' }
    expect(leesDeadline('2027-01-14', p)).toBe('2027-01-14')
    expect(leesDeadline('2027-02-20', p)).toBe('2027-02-20')
    expect(leesDeadline('2027-02-21', p)).toBeNull()
    expect(leesDeadline('2026-12-20', p)).toBeNull()
    expect(leesDeadline('2027-02-30', p)).toBeNull()
    expect(leesDeadline(16, p)).toBeNull()
  })

  test('doorgeven kan vanaf een week voor de deadline, ook te laat', () => {
    expect(magDoorgeven('2027-01-16', '2027-01-08')).toBe(false)
    expect(magDoorgeven('2027-01-16', '2027-01-09')).toBe(true)
    expect(magDoorgeven('2027-01-16', '2027-01-25')).toBe(true)
  })

  test('stand van het doorgeven', () => {
    expect(doorgeefStand('2027-01-16', '2027-01-02', null)).toBe('nog_niet')
    expect(doorgeefStand('2027-01-16', '2027-01-12', null)).toBe('binnenkort')
    expect(doorgeefStand('2027-01-16', '2027-01-16', null)).toBe('vandaag')
    expect(doorgeefStand('2027-01-16', '2027-01-17', null)).toBe('te_laat')
    expect(doorgeefStand('2027-01-16', '2027-01-20', '2027-01-16')).toBe('op_tijd')
    expect(doorgeefStand('2027-01-16', '2027-01-20', '2027-01-18')).toBe('laat_doorgegeven')
  })
})

describe('titel lezen', () => {
  test('de vaste vorm, ook met andere hoofdletters en spaties', () => {
    expect(leesTitel('Personal Training | Anouk Cools | Bladel | Amey', TRAINERS)).toEqual({ ok: true, soort: 'pt', klant: 'Anouk Cools', locatie: 'Bladel', ptId: 'amey', vrij: false, voorstel: 'Personal Training | Anouk Cools | Bladel | Amey' })
    expect(leesTitel(' personal training|Ellen en Marjan|Bergeijk|  KANE ', TRAINERS)).toMatchObject({ ok: true, klant: 'Ellen en Marjan', ptId: 'kane' })
    expect(leesTitel('Duo Personal Training | Ellen en Marjan | Bergeijk | Kane', TRAINERS)).toMatchObject({ ok: true, soort: 'pt', ptId: 'kane' })
    expect(leesTitel('Personal Training | Anouk | Bladel', TRAINERS)).toMatchObject({ ok: false, reden: 'vorm' })
  })

  test('volledige naam van de PT\'er werkt ook', () => {
    expect(leesTitel('Personal Training | X | Eersel | Iris de Vries', TRAINERS)).toMatchObject({ ok: true, ptId: 'iris' })
  })

  test('lijkt het op de vaste vorm, dan telt hij mee, met de goede titel als voorstel', () => {
    const geval: [string, string, string][] = [
      ['personal training - Hanneke - Iris - Bergeijk', 'iris', 'Personal Training | Hanneke | Bergeijk | Iris'],
      ['Huub vd Sanden PT Amey', 'amey', 'Personal Training | Huub vd Sanden | Locatie | Amey'],
      ['PT, kevin, boschdijk, amey', 'amey', 'Personal Training | Kevin | Boschdijk | Amey'],
      ['PT, Reshma & nanda kumar (duo), boschdijk, Amey', 'amey', 'Duo Personal Training | Reshma & Nanda Kumar | Boschdijk | Amey'],
      ['Tomasz + Dion: PT Someren (0612345678) Kane', 'kane', 'Duo Personal Training | Tomasz + Dion | Someren | Kane'],
      ['Mike de Hoog PT Someren (06 1234 5678) Kane', 'kane', 'Personal Training | Mike de Hoog | Someren | Kane'],
      ['Daniel Mandli, +36301231350 (Kane, Bergeijk)', 'kane', 'Personal Training | Daniel Mandli | Bergeijk | Kane'],
      ['Corin van Eijndhoven | Personal Training | Eersel | Kane', 'kane', 'Personal Training | Corin van Eijndhoven | Eersel | Kane'],
      ['Loet Meuwissen - PT 1 op 1 - Eersel - Kane', 'kane', 'Personal Training | Loet Meuwissen | Eersel | Kane'],
      ['Personal Training-  Pollyanna Moss Boschdijk / Amey', 'amey', 'Personal Training | Pollyanna Moss | Boschdijk | Amey'],
    ]
    for (const [titel, ptId, voorstel] of geval) {
      expect(leesTitel(titel, TRAINERS), titel).toMatchObject({ ok: true, soort: 'pt', ptId, vrij: true, voorstel })
    }
  })

  test('zonder PT\'er of zonder klant telt hij niet, wel met een voorstel', () => {
    expect(leesTitel('Huub vd Sanden', TRAINERS)).toEqual({ ok: false, reden: 'vorm', vermoedelijkPtId: null, voorstel: 'Personal Training | Huub vd Sanden | Locatie | Jouw naam' })
    expect(leesTitel('Iris en Teun personal training', TRAINERS)).toMatchObject({ ok: false, vermoedelijkPtId: 'iris' })
    expect(leesTitel('PT Amey', TRAINERS)).toMatchObject({ ok: false, voorstel: null })
  })

  test('zonder PT\'er of locatie in de titel helpen de klanten in de app', () => {
    const klanten = [
      { naam: 'Huub', club: 'bladel' as const, ptId: 'amey' },
      { naam: 'Bram Gijbels', club: 'bladel' as const, ptId: 'amey' },
      { naam: 'Toby', club: 'eindhoven' as const, ptId: 'kane' },
      { naam: 'Kevin', club: 'budel' as const, ptId: 'kane' },
      { naam: 'Kevin', club: 'eindhoven' as const, ptId: 'iris' },
    ]
    expect(leesTitel('Huub vd Sanden', TRAINERS, klanten)).toMatchObject({ ok: true, ptId: 'amey', locatie: 'Bladel', voorstel: 'Personal Training | Huub vd Sanden | Bladel | Amey' })
    expect(leesTitel('Toby Pt', TRAINERS, klanten)).toMatchObject({ ok: true, ptId: 'kane', locatie: 'Eindhoven' })
    expect(leesTitel('Lot Schellens PT Amey', TRAINERS, klanten)).toMatchObject({ ok: true, ptId: 'amey', locatie: 'Bladel' })
    // Twee PT'ers met een Kevin: niet te plaatsen.
    expect(leesTitel('Kevin PT', TRAINERS, klanten)).toMatchObject({ ok: false })
    // Kane heeft klanten in twee clubs: locatie blijft open.
    expect(leesTitel('Nieuwe klant PT Kane', TRAINERS, klanten)).toMatchObject({ ok: true, locatie: '' })
  })

  test('een PT\'er als klant: de laatste naam van een PT\'er is de PT\'er', () => {
    expect(leesTitel('PT - Iris - Bergeijk - Kane', TRAINERS)).toMatchObject({ ok: true, klant: 'Iris', ptId: 'kane' })
  })

  test('PT met een weging erbij telt wel, een losse weging niet', () => {
    expect(leesTitel('Pam en Lizzy duo PT + wegen Amey', TRAINERS)).toMatchObject({ ok: true, soort: 'pt', klant: 'Pam en Lizzy' })
    expect(leesTitel('Pam weging Amey', TRAINERS)).toMatchObject({ ok: true, soort: 'telt_niet', voorstel: 'Weging | Pam | Locatie | Amey' })
    expect(leesTitel('Lisanne Willems Pt Intake (Amey)', TRAINERS)).toMatchObject({ ok: true, soort: 'telt_niet', klant: 'Lisanne Willems' })
  })

  test('onbekende PT\'er', () => {
    expect(leesTitel('Personal Training | Anouk | Bladel | Piet', TRAINERS)).toMatchObject({ ok: false, reden: 'pt_onbekend' })
  })

  test('alleen PT-sessies tellen: intake, checks, metingen en dergelijke niet; fotoshoot apart', () => {
    for (const t of [
      'Intake | Anouk | Bladel | Amey',
      'Personal Training | Anouk weging | Bladel | Amey',
      'Personal Training | Anouk tussentijdse check | Bladel | Amey',
      'Check | Anouk | Bladel | Amey',
      'Personal Training | Anouk nulmeting | Bladel | Amey',
      'Personal Training | Anouk eindmeting | Bladel | Amey',
      'Evaluatie | Anouk | Bladel | Amey',
      'Kennismaking | Anouk | Bladel | Amey',
      'Proefles | Anouk | Bladel | Amey',
      'Groepsles | Anouk | Bladel | Amey',
      'Groepsles Anouk Amey',
    ]) expect(leesTitel(t, TRAINERS), t).toMatchObject({ ok: true, soort: 'telt_niet' })
    expect(leesTitel('Personal Training | Anouk Checkers | Bladel | Amey', TRAINERS)).toMatchObject({ ok: true, soort: 'pt' })
    expect(leesTitel('Fotoshoot | Anouk | Bladel | Amey', TRAINERS)).toMatchObject({ ok: true, soort: 'fotoshoot' })
  })
})

describe('urenoverzicht', () => {
  const periode = { van: '2026-12-21', tot: '2027-01-20' }

  test('telt per PT\'er alleen Personal Training binnen de periode', () => {
    const o = urenOverzicht([
      regel('Personal Training | Anouk | Bladel | Amey', '2027-01-06', '09:00', '10:00', 60),
      regel('Personal Training | Bas | Bladel | Amey', '2027-01-05', '16:15', '17:00', 45),
      regel('Intake | Cor | Bladel | Amey', '2027-01-07'),
      regel('Fotoshoot | Team | Bladel | Amey', '2027-01-08', '10:00', '12:00', 120),
      regel('Personal Training | Dirk | Bladel | Amey', '2027-01-21'),
      regel('Personal Training | Eva | Bladel | Amey', '2026-12-20'),
    ], TRAINERS, periode)
    const amey = o.perPt.find((p) => p.ptId === 'amey')!
    expect(amey.ptMinuten).toBe(105)
    expect(amey.fotoshootMinuten).toBe(120)
    expect(amey.afspraken.map((a) => a.klant)).toEqual(['Bas', 'Anouk', 'Cor', 'Team'])
    expect(aantalKlanten(amey)).toBe(2)
  })

  test('foute titels gaan naar de vermoedelijke PT\'er of naar onbekend', () => {
    const o = urenOverzicht([
      regel('Huub PT Amey'),
      regel('Huub - PT - Amey', '2027-01-06', null, null, 0),
      regel('Pam en Lizzy'),
      regel('Personal Training | Anouk | Bladel | Amey', '2027-01-05', null, null, 0),
      regel('   '),
    ], TRAINERS, periode)
    const amey = o.perPt.find((p) => p.ptId === 'amey')!
    expect(amey.ptMinuten).toBe(60)
    expect(amey.afspraken).toMatchObject([{ klant: 'Huub', voorstel: 'Personal Training | Huub | Locatie | Amey' }])
    expect(amey.teVerbeteren.map((f) => f.reden)).toEqual(['geen_tijd', 'geen_tijd'])
    expect(o.onbekend).toMatchObject([{ titel: 'Pam en Lizzy', voorstel: 'Duo Personal Training | Pam en Lizzy | Locatie | Jouw naam' }])
  })

  test('elke PT\'er staat erin, ook zonder afspraken', () => {
    expect(urenOverzicht([], TRAINERS, periode).perPt.map((p) => p.ptId)).toEqual(['amey', 'kane', 'iris'])
  })
})

test('urenTekst', () => {
  expect(urenTekst(0)).toBe('0 u')
  expect(urenTekst(45)).toBe('45 min')
  expect(urenTekst(120)).toBe('2 u')
  expect(urenTekst(750)).toBe('12 u 30 min')
})

describe('klanten uit de agenda die niet in de app staan', () => {
  test('dezelfde klant herkennen', () => {
    expect(zelfdeKlant('Anouk', 'Anouk Cools')).toBe(true)
    expect(zelfdeKlant('anouk cools', 'Anouk Cools')).toBe(true)
    expect(zelfdeKlant('Ellen en Marjan', 'Marjan & Ellen')).toBe(true)
    expect(zelfdeKlant('Huub vd Sanden', 'Huub van der Sanden')).toBe(true)
    expect(zelfdeKlant('Anouk', 'Bas Cools')).toBe(false)
    expect(zelfdeKlant('', 'Bas')).toBe(false)
  })

  test('club uit de locatie', () => {
    expect(clubVanLocatie('Bladel')).toBe('bladel')
    expect(clubVanLocatie('boschdijk')).toBe('eindhoven')
    expect(clubVanLocatie('Thuis')).toBeNull()
  })

  test('alleen Personal Training, per klant een keer, met het aantal afspraken', () => {
    const o = urenOverzicht([
      regel('Personal Training | Anouk Cools | Bladel | Amey', '2027-01-05'),
      regel('Personal Training | Nieuw Mens | Bladel | Amey', '2027-01-06'),
      regel('Personal Training | nieuw mens | Bladel | Amey', '2027-01-08'),
      regel('Intake | Lead Persoon | Bladel | Amey', '2027-01-07'),
    ], TRAINERS, { van: '2026-12-21', tot: '2027-01-20' })
    const amey = o.perPt.find((p) => p.ptId === 'amey')!
    expect(nietInApp(amey, ['Anouk Cools'])).toEqual([{ naam: 'Nieuw Mens', locatie: 'Bladel', club: 'bladel', afspraken: 2 }])
  })
})

describe('uren doorgeven', () => {
  test('totalen binnen en buiten; alleen PT-sessies; oude keuzes tellen niet', () => {
    const o = urenOverzicht([
      regel('Personal Training | Anouk | Bladel | Amey', '2027-01-05', '09:00', '10:00', 60),
      regel('Personal Training | Bas | Bladel | Amey', '2027-01-06', '09:00', '09:45', 45),
      regel('Personal Training | Cor | Bladel | Amey', '2027-01-07', '09:00', '10:30', 90),
      regel('Intake | Dirk | Bladel | Amey', '2027-01-08', '09:00', '10:00', 60),
    ], TRAINERS, { van: '2026-12-21', tot: '2027-01-20' })
    const amey = o.perPt.find((p) => p.ptId === 'amey')!
    const [a, b] = amey.afspraken
    const keuzes = new Map([[a.id, 'binnen' as const], [b.id, 'buiten' as const], ['weg', 'binnen' as const]])
    expect(dienstTotalen(amey, keuzes)).toEqual({ binnenMinuten: 60, buitenMinuten: 45, openMinuten: 90, openAantal: 1 })
  })
})
