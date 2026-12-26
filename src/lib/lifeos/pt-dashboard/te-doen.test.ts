import { describe, expect, test } from 'vitest'
import type { Lead } from '@/lib/lifeos/leads/leads'
import type { PtKlant } from './abonnementen'
import type { DossierTaak } from './dossier-agenda'
import { MAX_ZONDER_PLAN, teDoen, teDoenSleutel } from './te-doen'
import { MOMENTEN } from './traject'

const EIND = MOMENTEN.find((m) => m.soort === 'eind') ?? null

const lead = (id: string): Lead => ({
  id, naam: id, contact: null, club: 'eersel', bron: 'vloer', interesse: null, status: 'opvolgen', volgendeStap: null,
  opvolgdatum: null, opvolgtijd: null, reviewGevraagd: false, referralGevraagd: false, kentIemand: null, notitie: null, geenKlantReden: null,
  gesprokenOp: '2026-12-01', aangemaaktOp: '2026-12-01T10:00:00Z',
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
})
