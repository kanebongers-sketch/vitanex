import { describe, expect, test } from 'vitest'
import type { Lead } from '@/lib/lifeos/leads/leads'
import type { PtKlant } from './abonnementen'
import type { DossierTaak } from './dossier-agenda'
import { MAX_ZONDER_PLAN, openKennismakingen, teBedanken, teDoen, teDoenSleutel } from './te-doen'
import { MOMENTEN } from './traject'

const EIND = MOMENTEN.find((m) => m.soort === 'eind') ?? null

const lead = (id: string, over: Partial<Lead> = {}): Lead => ({
  id, naam: id, contact: null, club: 'eersel', bron: 'vloer', interesse: null, status: 'opvolgen', volgendeStap: null,
  opvolgdatum: null, opvolgtijd: null, reviewGevraagd: false, referralGevraagd: false, kentIemand: null, notitie: null, geenKlantReden: null,
  gesprokenOp: '2026-12-01', aangemaaktOp: '2026-12-01T10:00:00Z', ...over,
})
const klant = (id: string): PtKlant => ({
  id, naam: id, contact: null, duoPartner: null, club: 'eersel', abonnement: '1x', startdatum: '2026-10-20', status: 'actief', opgezegdOp: null,
  notitie: null, leadId: null, prijsAfwijkend: null, stopReden: null, referralGevraagdOp: null, bevrorenVan: null, bevrorenTot: null,
})
const taak = (k: PtKlant, over: Partial<DossierTaak> = {}): DossierTaak => ({ klant: k, week: 12, moment: null, signalen: [], dagenSindsMeting: 5, ...over })

describe('teDoen', () => {
  test('een lijst in vaste volgorde, elk ding een keer', () => {
    const anna = klant('anna')
    const bert = klant('bert')
    const lijst = teDoen(
      { leadsTeLaat: [lead('laat')], leadsVandaag: [lead('nu')], verlenggesprek: [{ klant: anna, einde: '2027-01-20' }], referral: [bert] },
      [taak(anna, { moment: EIND }), taak(bert, { signalen: ['nulmeting_ontbreekt'] })],
      [lead('los')],
      [{ klant: klant('cor'), reden: 'lang_niet', dagen: 12 }],
    )
    expect(lijst.map(teDoenSleutel)).toEqual(['lead-laat', 'lead-nu', 'stil-cor', 'dossier-bert', 'verleng-anna', 'referral-bert', 'lead-los'])
  })

  test('eindevaluatie met een ontbrekend dossierstuk blijft wel staan', () => {
    const anna = klant('anna')
    const lijst = teDoen(
      { leadsTeLaat: [], leadsVandaag: [], verlenggesprek: [{ klant: anna, einde: '2027-01-20' }], referral: [] },
      [taak(anna, { moment: EIND, signalen: ['intake_ontbreekt'] })],
      [],
    )
    expect(lijst.map(teDoenSleutel)).toEqual(['dossier-anna', 'verleng-anna'])
  })

  test('hooguit een paar leads zonder volgende stap', () => {
    const lijst = teDoen({ leadsTeLaat: [], leadsVandaag: [], verlenggesprek: [], referral: [] }, [], Array.from({ length: 9 }, (_, i) => lead(`l${i}`)))
    expect(lijst).toHaveLength(MAX_ZONDER_PLAN)
  })

  test('kennismaking bovenaan, en die lead niet nog eens als opvolging', () => {
    const vandaag = '2026-12-28'
    const leads = [
      lead('later', { kennismakingOp: '2026-12-30' }),
      lead('vandaag', { kennismakingOp: vandaag, kennismakingTijd: '18:00', opvolgdatum: vandaag }),
      lead('gisteren', { kennismakingOp: '2026-12-27' }),
      lead('afgevinkt', { kennismakingOp: '2026-12-27', kennismakingUitkomst: 'geweest' }),
      lead('klant', { kennismakingOp: '2026-12-27', status: 'klant' }),
    ]
    const k = openKennismakingen(leads, vandaag)
    expect(k.map((x) => [x.lead.id, x.wanneer])).toEqual([['gisteren', 'geweest'], ['vandaag', 'vandaag']])
    const lijst = teDoen({ leadsTeLaat: [], leadsVandaag: [leads[1]], verlenggesprek: [], referral: [] }, [], [], [], { kennismaking: k, bedank: [] })
    expect(lijst.map(teDoenSleutel)).toEqual(['kennismaking-gisteren', 'kennismaking-vandaag'])
  })

  test('geen referralvraag aan een klant die minder komt', () => {
    const anna = klant('anna')
    const lijst = teDoen({ leadsTeLaat: [], leadsVandaag: [], verlenggesprek: [], referral: [anna, klant('bert')] }, [], [], [{ klant: anna, reden: 'lang_niet', dagen: 12 }])
    expect(lijst.map(teDoenSleutel)).toEqual(['stil-anna', 'referral-bert'])
  })

  test('bedanken: alleen als de vriend klant werd en nog niet bedankt', () => {
    const anna = klant('anna')
    const leads = [
      lead('vriend1', { verwezenDoor: 'anna', status: 'klant' }),
      lead('vriend2', { verwezenDoor: 'anna', status: 'opvolgen' }),
      lead('vriend3', { verwezenDoor: 'anna', status: 'klant', referralBedanktOp: '2026-12-20' }),
      lead('vriend4', { verwezenDoor: 'onbekend', status: 'klant' }),
    ]
    expect(teBedanken(leads, [anna]).map((b) => [b.lead.id, b.klant.id])).toEqual([['vriend1', 'anna']])
  })
})
