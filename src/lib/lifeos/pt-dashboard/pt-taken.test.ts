import { describe, expect, test } from 'vitest'
import type { Lead } from '@/lib/lifeos/leads/leads'
import type { PtKlant } from './abonnementen'
import type { DossierStand } from './dossier-opslag'
import { aantalTaken, pushMelding, ptTaken } from './pt-taken'

const lead = (id: string, over: Partial<Lead> = {}): Lead => ({
  id, naam: id, contact: null, club: 'eersel', bron: 'vloer', interesse: null, status: 'opvolgen', volgendeStap: null,
  opvolgdatum: null, opvolgtijd: null, reviewGevraagd: false, referralGevraagd: false, kentIemand: null, notitie: null, geenKlantReden: null,
  gesprokenOp: '2026-12-01', aangemaaktOp: '2026-12-01T10:00:00Z', ...over,
})
const klant = (id: string, startdatum: string, over: Partial<PtKlant> = {}): PtKlant => ({
  id, naam: id, contact: null, duoPartner: null, club: 'eersel', abonnement: '1x', startdatum, status: 'actief', opgezegdOp: null,
  notitie: null, leadId: null, prijsAfwijkend: null, stopReden: null, referralGevraagdOp: null, bevrorenVan: null, bevrorenTot: null, ...over,
})
const compleet: DossierStand = { intake: true, startmeting: true, laatsteMeting: '2027-01-10', laatsteSessie: null }
const VANDAAG = '2027-01-12'

describe('ptTaken', () => {
  test('leads te laat en vandaag; gesloten leads tellen niet', () => {
    const t = ptTaken(
      [
        lead('laat', { opvolgdatum: '2027-01-10' }),
        lead('nu', { opvolgdatum: VANDAAG }),
        lead('later', { opvolgdatum: '2027-01-20' }),
        lead('klant', { status: 'klant', opvolgdatum: '2027-01-01' }),
      ],
      [],
      new Map(),
      VANDAAG,
    )
    expect(t.leadsTeLaat.map((l) => l.id)).toEqual(['laat'])
    expect(t.leadsVandaag.map((l) => l.id)).toEqual(['nu'])
  })

  test('intake en startmeting uit de dossierregels', () => {
    const t = ptTaken([], [klant('nieuw', '2027-01-05')], new Map([['nieuw', { ...compleet, intake: false, startmeting: false, laatsteMeting: null }]]), VANDAAG)
    expect(t.intake.map((k) => k.id)).toEqual(['nieuw'])
    expect(t.startmeting.map((k) => k.id)).toEqual(['nieuw'])
  })

  test('verlenggesprek: einde vaste periode binnen 14 dagen, niet bij opgezegd of bevroren', () => {
    // Start 25-10-2026: vaste periode tot en met 24-01-2027.
    const klanten = [
      klant('bijna', '2026-10-25'),
      klant('ver', '2026-12-01'),
      klant('opgezegd', '2026-10-25', { status: 'opgezegd', opgezegdOp: '2027-01-02' }),
      klant('bevroren', '2026-10-25', { status: 'bevroren', bevrorenVan: '2027-01-01', bevrorenTot: '2027-02-01' }),
    ]
    const stand = new Map(klanten.map((k) => [k.id, compleet]))
    const t = ptTaken([], klanten, stand, VANDAAG)
    expect(t.verlenggesprek).toEqual([{ klant: klanten[0], einde: '2027-01-24' }])
  })

  test('referral vanaf week 6, alleen als nog nooit gevraagd', () => {
    const klanten = [
      klant('week8', '2026-11-20'),
      klant('week2', '2027-01-01'),
      klant('gevraagd', '2026-11-20', { referralGevraagdOp: '2026-12-15' }),
    ]
    const t = ptTaken([], klanten, new Map(klanten.map((k) => [k.id, compleet])), VANDAAG)
    expect(t.referral.map((k) => k.id)).toEqual(['week8'])
  })
})

describe('pushMelding', () => {
  test('telt op, zonder namen', () => {
    const t = ptTaken(
      [lead('Sanne', { opvolgdatum: '2027-01-10' }), lead('Mark', { opvolgdatum: VANDAAG })],
      [klant('Lisa', '2027-01-05'), klant('Tom', '2026-11-20')],
      new Map([['Lisa', { ...compleet, intake: true, startmeting: false, laatsteMeting: null }], ['Tom', compleet]]),
      VANDAAG,
    )
    const m = pushMelding(t)
    expect(m).toEqual({ titel: 'Er staat iets te laat', tekst: '2 leads opvolgen · 1 startmeting. En 1 klant om een referral vragen.' })
    expect(JSON.stringify(m)).not.toMatch(/Sanne|Mark|Lisa|Tom/)
    expect(aantalTaken(t)).toBe(4)
  })

  test('niets dringends, of alleen een referral: geen melding', () => {
    expect(pushMelding(ptTaken([], [], new Map(), VANDAAG))).toBeNull()
    const alleenReferral = ptTaken([], [klant('a', '2026-11-20')], new Map([['a', compleet]]), VANDAAG)
    expect(alleenReferral.referral).toHaveLength(1)
    expect(pushMelding(alleenReferral)).toBeNull()
  })
})
