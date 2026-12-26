import { describe, expect, test } from 'vitest'
import type { PtKlant } from './abonnementen'
import type { Sessie } from './sessies'
import { stopSignalen, stopSignaalTekst } from './stopsignaal'

const klant = (id: string, over: Partial<PtKlant> = {}): PtKlant => ({
  id, naam: id, contact: null, duoPartner: null, club: 'eersel', abonnement: '2x', startdatum: '2026-10-01', status: 'actief', opgezegdOp: null,
  notitie: null, leadId: null, prijsAfwijkend: null, stopReden: null, referralGevraagdOp: null, bevrorenVan: null, bevrorenTot: null, ...over,
})
let n = 0
const sessie = (klantId: string, datum: string, uitkomst: Sessie['uitkomst'] = 'gegeven'): Sessie => ({ id: `s${n++}`, klantId, datum, uitkomst, begintijd: null, duurMin: 60 })
// Woensdag; deze week begint maandag 2027-01-18, de twee weken ervoor op 4 en 11 januari.
const VANDAAG = '2027-01-20'
const geen = new Map()

describe('stopSignalen', () => {
  test('10 dagen geen sessie geeft een signaal, een no-show telt niet als gekomen', () => {
    const s = stopSignalen([klant('anna')], [sessie('anna', '2027-01-08'), sessie('anna', '2027-01-15', 'no_show')], geen, VANDAAG)
    expect(s).toEqual([expect.objectContaining({ reden: 'lang_niet', dagen: 12 })])
    expect(stopSignaalTekst(s[0])).toBe('Al 12 dagen geen sessie. Even bellen of appen?')
  })

  test('twee weken op rij minder dan het abonnement', () => {
    const s = stopSignalen([klant('bert')], [sessie('bert', '2027-01-05'), sessie('bert', '2027-01-12'), sessie('bert', '2027-01-19')], geen, VANDAAG)
    expect(s).toEqual([expect.objectContaining({ reden: 'minder', gebruikt: [1, 1], verwacht: 2 })])
  })

  test('volgens afspraak getraind: niets', () => {
    const sessies = ['2027-01-05', '2027-01-07', '2027-01-12', '2027-01-14'].map((d) => sessie('cor', d))
    expect(stopSignalen([klant('cor')], sessies, geen, VANDAAG)).toEqual([])
  })

  test('geen enkele sessie bijgehouden: geen vals alarm', () => {
    expect(stopSignalen([klant('dirk')], [], geen, VANDAAG)).toEqual([])
  })

  test('pas begonnen met bijhouden: de weken ervoor tellen niet', () => {
    expect(stopSignalen([klant('eva')], [sessie('eva', '2027-01-13'), sessie('eva', '2027-01-19')], geen, VANDAAG)).toEqual([])
  })

  test('bevroren, opgezegd, coaching of net gestart: niets', () => {
    const oud = [sessie('x', '2026-12-20')]
    const gevallen = [
      klant('x', { status: 'bevroren', bevrorenVan: '2027-01-01', bevrorenTot: '2027-02-01' }),
      klant('x', { status: 'gestopt' }),
      klant('x', { abonnement: 'coaching' }),
      klant('x', { startdatum: '2027-01-15' }),
    ]
    for (const k of gevallen) expect(stopSignalen([k], oud, geen, VANDAAG), k.status + k.abonnement).toEqual([])
  })

  test('1x per 2 weken: pas na 17 dagen', () => {
    const k = klant('fien', { abonnement: '1x_2w' })
    expect(stopSignalen([k], [sessie('fien', '2027-01-06')], geen, VANDAAG)).toEqual([])
    expect(stopSignalen([k], [sessie('fien', '2027-01-02')], geen, VANDAAG)).toEqual([expect.objectContaining({ reden: 'lang_niet', dagen: 18 })])
  })
})
