import { describe, expect, it } from 'vitest'
import { bijzonder, trajectBeeld, trajectTekst, trajectUit, wieTekst } from './trajecten'

const NAMEN = new Map([['p1', 'Piet'], ['p2', 'Anna']])
const VANDAAG = '2027-01-11'
const rij = (o: Record<string, unknown> = {}) => ({
  id: 'k', naam: 'Klant', duo_partner: null, locatie: 'someren', abonnement: '1x', startdatum: '2026-10-01', status: 'actief',
  opgezegd_op: null, bevroren_van: null, bevroren_tot: null, persoon_id: 'p1', ...o,
})
const t = (o: Record<string, unknown> = {}) => trajectUit(rij(o), NAMEN)!

describe('trajectBeeld', () => {
  const beeld = trajectBeeld([
    t({ id: '1', naam: 'Zoe' }),
    t({ id: '2', naam: 'Bas', persoon_id: 'p2', abonnement: 'duo_1x', duo_partner: 'Eva' }),
    t({ id: '3', naam: 'Cas', status: 'bevroren', bevroren_van: '2027-01-01', bevroren_tot: '2027-01-31' }),
    t({ id: '4', naam: 'Dirk', status: 'opgezegd', opgezegd_op: '2026-12-10' }),
    t({ id: '5', naam: 'Weg', status: 'opgezegd', opgezegd_op: '2026-11-10', startdatum: '2026-01-01' }),
    t({ id: '6', naam: 'Straks', startdatum: '2027-01-20' }),
    t({ id: '7', naam: 'Gestopt', status: 'gestopt', opgezegd_op: '2026-12-01' }),
  ], VANDAAG)

  it('telt wat loopt, ook bevroren en opgezegd tot de laatste dag', () => {
    expect(beeld).toMatchObject({ lopend: 4, personen: 5, bevroren: 1, opgezegd: 1 })
    expect(beeld.soorten).toEqual([{ label: '1x per week', aantal: 3 }, { label: 'Duo · 1x per week', aantal: 1 }])
    expect(beeld.perClub.find((c) => c.club === 'someren')?.aantal).toBe(4)
  })
  it('zet ze per PT\'er op naam en houdt starters apart', () => {
    expect(beeld.perPt.map((p) => [p.pt, p.trajecten.map((x) => x.naam)])).toEqual([['Anna', ['Bas']], ['Piet', ['Cas', 'Dirk', 'Zoe']]])
    expect(beeld.straks.map((x) => x.naam)).toEqual(['Straks'])
  })
})

describe('teksten', () => {
  it('duo, soort en bijzonderheden', () => {
    expect(wieTekst(t({ duo_partner: 'Eva' }))).toBe('Klant en Eva')
    expect(trajectTekst(t(), VANDAAG)).toBe('1x per week, sinds 1 okt 2026')
    expect(bijzonder(t({ status: 'opgezegd', opgezegd_op: '2026-12-10' }), VANDAAG)).toBe('Opgezegd, loopt tot en met 31 jan')
    expect(bijzonder(t({ status: 'bevroren', bevroren_van: '2027-01-01', bevroren_tot: '2027-01-31' }), VANDAAG)).toBe('Bevroren tot 31 jan')
    expect(bijzonder(t(), VANDAAG)).toBeNull()
  })
  it('een onleesbare rij valt weg, een onbekende PT\'er niet', () => {
    expect(trajectUit(rij({ locatie: 'maan' }), NAMEN)).toBeNull()
    expect(t({ persoon_id: 'x' }).pt).toBe("Onbekende PT'er")
  })
})
