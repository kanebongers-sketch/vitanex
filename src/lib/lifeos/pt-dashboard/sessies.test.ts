import { describe, expect, test } from 'vitest'
import type { PtKlant } from './abonnementen'
import { leesSessieInvoer, maandagVanDag, sessiesWeek, teltAlsSessie, weekStand, type Sessie } from './sessies'

const klant = (id: string, over: Partial<PtKlant> = {}): PtKlant => ({
  id, naam: id, contact: null, duoPartner: null, club: 'eersel', abonnement: '2x', startdatum: '2026-11-01', status: 'actief', opgezegdOp: null,
  notitie: null, leadId: null, prijsAfwijkend: null, stopReden: null, referralGevraagdOp: null, bevrorenVan: null, bevrorenTot: null, ...over,
})
const s = (klantId: string, datum: string, uitkomst: Sessie['uitkomst'], id = `${klantId}-${datum}-${uitkomst}`): Sessie => ({ id, klantId, datum, uitkomst, begintijd: null, duurMin: 60 })
const VANDAAG = '2027-01-13' // woensdag

describe('sessies', () => {
  test('maandag van de week', () => {
    expect(maandagVanDag(VANDAAG)).toBe('2027-01-11')
    expect(maandagVanDag('2027-01-17')).toBe('2027-01-11') // zondag
    expect(maandagVanDag('2027-01-11')).toBe('2027-01-11')
  })

  test('binnen 24 uur afgezegd en no-show tellen als sessie, op tijd afgezegd niet', () => {
    expect(teltAlsSessie('gegeven')).toBe(true)
    expect(teltAlsSessie('laat_afgezegd')).toBe(true)
    expect(teltAlsSessie('no_show')).toBe(true)
    expect(teltAlsSessie('afgezegd')).toBe(false)
  })

  test('weekstand: 2x per week, een gegeven en een op tijd afgezegd = 1 open', () => {
    const st = weekStand(klant('a'), [s('a', '2027-01-11', 'gegeven'), s('a', '2027-01-12', 'afgezegd'), s('a', '2027-01-05', 'gegeven')], '2027-01-11')
    expect(st).toMatchObject({ verwacht: 2, gebruikt: 1, afgezegd: 1, open: 1 })
    expect(st.sessies).toHaveLength(2)
  })

  test('bevroren de hele week of nog niet gestart: niets verwacht', () => {
    expect(weekStand(klant('b', { status: 'bevroren', bevrorenVan: '2027-01-01', bevrorenTot: '2027-02-01' }), [], '2027-01-11').verwacht).toBe(0)
    expect(weekStand(klant('c', { startdatum: '2027-02-01' }), [], '2027-01-11').verwacht).toBe(0)
    // Start op donderdag: deze week telt mee.
    expect(weekStand(klant('d', { startdatum: '2027-01-14', abonnement: '1x' }), [], '2027-01-11').verwacht).toBe(1)
  })

  test('weekoverzicht: open sessies bovenaan, totalen', () => {
    const w = sessiesWeek([klant('klaar', { abonnement: '1x' }), klant('open'), klant('gestopt', { status: 'gestopt', opgezegdOp: '2026-12-01' })], [s('klaar', '2027-01-12', 'gegeven')], VANDAAG)
    expect(w.rijen.map((r) => r.klant.id)).toEqual(['open', 'klaar'])
    expect(w.open).toBe(2)
    expect(w.gebruikt).toBe(1)
  })

  test('invoer: geen toekomst, niet te ver terug, geldige uitkomst', () => {
    expect(leesSessieInvoer({ datum: VANDAAG, uitkomst: 'gegeven' }, VANDAAG)).toEqual({ ok: true, waarde: { datum: VANDAAG, uitkomst: 'gegeven', begintijd: null, duurMin: 60 } })
    expect(leesSessieInvoer({ datum: VANDAAG, uitkomst: 'gegeven', begintijd: '19:30', duurMin: 45 }, VANDAAG)).toEqual({ ok: true, waarde: { datum: VANDAAG, uitkomst: 'gegeven', begintijd: '19:30', duurMin: 45 } })
    expect(leesSessieInvoer({ datum: VANDAAG, uitkomst: 'gegeven', begintijd: '25:00' }, VANDAAG).ok).toBe(false)
    expect(leesSessieInvoer({ datum: VANDAAG, uitkomst: 'gegeven', duurMin: 5 }, VANDAAG).ok).toBe(false)
    expect(leesSessieInvoer({ datum: '2027-01-14', uitkomst: 'gegeven' }, VANDAAG).ok).toBe(false)
    expect(leesSessieInvoer({ datum: '2026-10-01', uitkomst: 'gegeven' }, VANDAAG).ok).toBe(false)
    expect(leesSessieInvoer({ datum: VANDAAG, uitkomst: 'weg' }, VANDAAG).ok).toBe(false)
  })
})
