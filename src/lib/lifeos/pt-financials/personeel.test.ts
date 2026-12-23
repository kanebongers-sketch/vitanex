import { describe, expect, test } from 'vitest'
import { extraKostenMaand, kostenVanSessie, leesTarief, tariefOp, type Tarief } from './personeel'
import { LEGE_REGELS } from './werktijden'

const T: Tarief[] = [
  { geldigVanaf: '2026-01-01', uurloon: 1800, bonusPerUur: 1000, lastenBp: 0, extraPerMaand: 0 },
  { geldigVanaf: '2027-02-01', uurloon: 2000, bonusPerUur: 1200, lastenBp: 2500, extraPerMaand: 5000 },
]
const s = (datum: string, start: string | null, duurMin = 60) => ({ persoonId: 'joey', vestiging: 'budel', datum, start, duurMin })

describe('tarieven met historie', () => {
  test('een sessie gebruikt het tarief dat op die dag gold', () => {
    expect(tariefOp(T, '2027-01-31')?.uurloon).toBe(1800)
    expect(tariefOp(T, '2027-02-01')?.uurloon).toBe(2000)
    expect(tariefOp(T, '2025-12-31')).toBeNull()
  })
})

describe('bonus en loon', () => {
  test('binnen vaste werktijden: alleen de bonus', () => {
    const k = kostenVanSessie(s('2027-01-11', '10:00'), T, LEGE_REGELS)
    expect(k).toMatchObject({ minutenBinnen: 60, minutenBuiten: 0, bonus: 1000, loon: 0, lasten: 0 })
  })

  test('buiten vaste werktijden: uurloon plus bonus', () => {
    const k = kostenVanSessie(s('2027-01-11', '19:00'), T, LEGE_REGELS)
    expect(k).toMatchObject({ minutenBinnen: 0, minutenBuiten: 60, bonus: 1000, loon: 1800 })
  })

  test('weekend telt als buiten', () => {
    expect(kostenVanSessie(s('2027-01-16', '10:00'), T, LEGE_REGELS).loon).toBe(1800)
  })

  test('over de grens: loon naar rato, bonus over het hele uur', () => {
    const k = kostenVanSessie(s('2027-01-11', '16:30'), T, LEGE_REGELS)
    expect(k).toMatchObject({ minutenBinnen: 30, minutenBuiten: 30, bonus: 1000, loon: 900 })
  })

  test('nieuw tarief met werkgeverslasten geldt alleen vanaf zijn datum', () => {
    const k = kostenVanSessie(s('2027-02-02', '19:00'), T, LEGE_REGELS)
    expect(k).toMatchObject({ bonus: 1200, loon: 2000, lasten: 800 })
    expect(kostenVanSessie(s('2027-01-29', '19:00'), T, LEGE_REGELS).lasten).toBe(0)
  })

  test('geen tijd ingevuld: bonus zeker, loon gemeld als onbekend', () => {
    const k = kostenVanSessie(s('2027-01-11', null), T, LEGE_REGELS)
    expect(k).toMatchObject({ tijdOnbekend: true, bonus: 1000, loon: 0 })
  })

  test('geen tarief: niets berekend en gemeld', () => {
    expect(kostenVanSessie(s('2025-06-01', '10:00'), T, LEGE_REGELS)).toMatchObject({ tariefOntbreekt: true, bonus: 0, loon: 0 })
  })

  test('buiten werktijd zonder uurloon: gemeld', () => {
    const zonder: Tarief[] = [{ geldigVanaf: '2026-01-01', uurloon: null, bonusPerUur: 1000, lastenBp: 0, extraPerMaand: 0 }]
    expect(kostenVanSessie(s('2027-01-11', '19:00'), zonder, LEGE_REGELS)).toMatchObject({ uurloonOntbreekt: true, loon: 0, bonus: 1000 })
  })

  test('vaste extra kosten per maand met lasten', () => {
    expect(extraKostenMaand(T, '2027-02')).toEqual({ extra: 5000, lasten: 1250 })
    expect(extraKostenMaand(T, '2027-01')).toEqual({ extra: 0, lasten: 0 })
  })

  test('tarief invoer controleren', () => {
    expect(leesTarief({ geldigVanaf: '2027-01-01', uurloon: 1800, bonusPerUur: 1000, lastenBp: 2000, extraPerMaand: 0 }).ok).toBe(true)
    expect(leesTarief({ geldigVanaf: '2027-01-01', uurloon: '', bonusPerUur: 1000 }).ok).toBe(true)
    expect(leesTarief({ geldigVanaf: 'x', bonusPerUur: 1000 }).ok).toBe(false)
    expect(leesTarief({ geldigVanaf: '2027-01-01', bonusPerUur: -1 }).ok).toBe(false)
    expect(leesTarief({ geldigVanaf: '2027-01-01', bonusPerUur: 1000, lastenBp: 20000 }).ok).toBe(false)
  })
})
