import { describe, expect, test } from 'vitest'
import { maandPeriode } from './periode'
import { kostenVanSessie, type Tarief } from './personeel'
import { bereken, omzetVoorMarge, type Invoer, type Kostenpost, type Transactie } from './resultaat'
import { LEGE_REGELS } from './werktijden'

const JAN = maandPeriode(2027, 1)
const T: Tarief[] = [{ geldigVanaf: '2026-01-01', uurloon: 2000, bonusPerUur: 1000, lastenBp: 0, extraPerMaand: 0 }]
const tr = (id: string, over: Partial<Transactie> = {}): Transactie => ({ id, datum: '2027-01-05', bedragIncl: 29900, btwBp: 2100, vestiging: 'budel', persoonId: 'joey', ...over })
const kost = (id: string, over: Partial<Kostenpost> = {}): Kostenpost => ({ id, datum: '2027-01-10', excl: 10000, btw: 2100, btwAftrekbaar: true, soort: 'algemeen', vestiging: null, categorieId: 'software', teltIn: 'netto', ...over })

function invoer(over: Partial<Invoer> = {}): Invoer {
  return {
    transacties: [tr('a'), tr('b', { bedragIncl: 49900 }), tr('c', { datum: '2027-02-01' })],
    personeel: [
      kostenVanSessie({ persoonId: 'joey', vestiging: 'budel', datum: '2027-01-11', start: '10:00', duurMin: 60 }, T, LEGE_REGELS), // 10 bonus
      kostenVanSessie({ persoonId: 'joey', vestiging: 'budel', datum: '2027-01-12', start: '19:00', duurMin: 60 }, T, LEGE_REGELS), // 10 + 20
    ],
    extra: [],
    kosten: [kost('k1'), kost('k2', { soort: 'vestiging', vestiging: 'budel', teltIn: 'operationeel', excl: 5000, btw: 1050, categorieId: 'marketing' })],
    vast: [{ vestiging: 'budel', maand: '2027-01', bedrag: 2500 }],
    ...over,
  }
}

describe('resultaat', () => {
  test('omzet alleen geïncasseerd in de periode, btw apart', () => {
    const r = bereken(invoer(), { periode: JAN })
    expect(r.omzet).toEqual({ incl: 79800, excl: 24711 + 41240, btw: 5189 + 8660, transacties: 2 })
    expect(r.omzet.excl + r.omzet.btw).toBe(r.omzet.incl)
  })

  test('bruto, operationeel en netto zonder dubbele aftrek', () => {
    const r = bereken(invoer(), { periode: JAN })
    expect(r.personeel).toMatchObject({ bonus: 2000, loon: 2000, totaal: 4000, sessies: 2, minutenBinnen: 60, minutenBuiten: 60 })
    expect(r.brutowinst).toBe(r.omzet.excl - 4000)
    expect(r.operationeel).toBe(r.brutowinst - 5000 - 2500)
    expect(r.netto).toBe(r.operationeel - 10000)
    expect(r.totaleKosten).toBe(4000 + 5000 + 2500 + 10000)
    expect(r.omzet.excl - r.totaleKosten).toBe(r.netto)
  })

  test('btw: aftrekbare voorbelasting is geen kostenpost en wordt een keer verrekend', () => {
    const r = bereken(invoer(), { periode: JAN })
    expect(r.btw.ontvangen).toBe(r.omzet.btw)
    expect(r.btw.voorbelasting).toBe(2100 + 1050)
    expect(r.btw.afdragen).toBe(r.omzet.btw - 3150)
  })

  test('niet-aftrekbare btw telt wel als kosten, niet als voorbelasting', () => {
    const r = bereken(invoer({ kosten: [kost('k', { btwAftrekbaar: false })] }), { periode: JAN })
    expect(r.kosten.netto).toBe(12100)
    expect(r.btw.voorbelasting).toBe(0)
    expect(r.kosten.nietAftrekbareBtw).toBe(2100)
  })

  test('uitgesloten kosten tellen nergens mee', () => {
    const r = bereken(invoer({ kosten: [kost('k', { teltIn: 'uitsluiten' })] }), { periode: JAN })
    expect(r.kosten.uitgesloten).toBe(10000)
    expect(r.netto).toBe(r.operationeel)
  })

  test('filter op vestiging: geen algemene kosten, wel eigen vaste kosten', () => {
    const inv = invoer({ transacties: [tr('a'), tr('x', { vestiging: 'eersel' })] })
    const r = bereken(inv, { periode: JAN, vestiging: 'budel' })
    expect(r.omzet.transacties).toBe(1)
    expect(r.kosten.netto).toBe(0)
    expect(r.kosten.operationeel).toBe(5000)
    expect(r.vasteVestigingskosten).toBe(2500)
  })

  test('filter op PT-medewerker: alleen zijn omzet en personeelskosten', () => {
    const inv = invoer({ transacties: [tr('a'), tr('y', { persoonId: 'anna' })], extra: [{ persoonId: 'joey', maand: '2027-01', extra: 3000, lasten: 0 }] })
    const r = bereken(inv, { periode: JAN, persoonId: 'joey' })
    expect(r.omzet.transacties).toBe(1)
    expect(r.totaleKosten).toBe(4000 + 3000)
    expect(r.vasteVestigingskosten).toBe(0)
  })

  test('marges en break-even; geen omzet = geen marge', () => {
    const r = bereken(invoer(), { periode: JAN })
    expect(r.breakEven.alles).toBe(r.totaleKosten)
    expect(r.breakEven.personeel).toBe(4000)
    expect(omzetVoorMarge({ totaleKosten: 7500, omzet: { incl: 0, excl: 5000, btw: 0, transacties: 0 } }, 2500)).toEqual({ nodig: 10000, extra: 5000 })
    expect(bereken(invoer({ transacties: [] }), { periode: JAN }).marges.netto).toBeNull()
  })

  test('ontbrekende gegevens worden geteld, niet geschat', () => {
    const inv = invoer({
      transacties: [tr('z', { vestiging: null, persoonId: null })],
      personeel: [kostenVanSessie({ persoonId: 'joey', vestiging: null, datum: '2027-01-11', start: null, duurMin: 60 }, T, LEGE_REGELS)],
    })
    const r = bereken(inv, { periode: JAN })
    expect(r.ontbreekt).toMatchObject({ sessiesZonderTijd: 1, transactiesZonderVestiging: 1, transactiesZonderPt: 1 })
  })
})
