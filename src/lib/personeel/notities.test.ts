import { describe, expect, it } from 'vitest'
import { PLEKKEN, groepeer, leesNotitieInvoer, naarVel, plakVel, sorteer, splitsVel, uitVel, voorbeeld, zoek, type Notitie } from './notities'

const n = (id: string, o: Partial<Notitie> = {}): Notitie => ({ id, plek: 'someren', titel: id, inhoud: '', vastgezet: false, door: null, bijgewerktOp: '2026-12-01T10:00:00Z', ...o })

describe('notities', () => {
  it('heeft 8 vestigingen plus PT als plek', () => {
    expect(PLEKKEN).toHaveLength(9)
    expect(PLEKKEN).toContain('pt')
  })
  it('zet vastgezette notities bovenaan, daarna de nieuwste', () => {
    const lijst = sorteer([n('a'), n('b', { bijgewerktOp: '2026-12-02T10:00:00Z' }), n('c', { vastgezet: true })])
    expect(lijst.map((x) => x.id)).toEqual(['c', 'b', 'a'])
  })
  it('groepeert zoals Notities van Apple, op de Nederlandse dag', () => {
    const lijst = [n('a', { vastgezet: true }), n('b', { bijgewerktOp: '2026-12-30T23:30:00Z' }), n('c', { bijgewerktOp: '2026-12-30T10:00:00Z' }), n('d')]
    expect(groepeer(lijst, new Date('2026-12-31T10:00:00Z')).map((g) => [g.kop, g.notities.map((x) => x.id)])).toEqual([
      ['Vastgezet', ['a']], ['Vandaag', ['b']], ['Afgelopen 7 dagen', ['c']], ['Eerder', ['d']],
    ])
  })
  it('splitst een vel in de eerste regel en de rest, en weer terug', () => {
    for (const t of ['', 'Titel', 'Titel\nregel\n\nnog een', '\nzonder titel']) expect(plakVel(splitsVel(t).titel, splitsVel(t).rest)).toBe(t)
  })
  it('zoekt op alle woorden in titel en tekst', () => {
    const lijst = [n('Sleutel kluis', { inhoud: 'Code staat bij de manager' }), n('Leverancier', { inhoud: 'Bel op maandag' })]
    expect(zoek(lijst, 'KLUIS manager').map((x) => x.id)).toEqual(['Sleutel kluis'])
    expect(zoek(lijst, '  ')).toHaveLength(2)
  })
  it('kort lange tekst in voor de lijst', () => {
    expect(voorbeeld('a\n\nb')).toBe('a b')
    expect(voorbeeld('x'.repeat(200), 10)).toHaveLength(10)
  })
  it('controleert invoer', () => {
    expect(leesNotitieInvoer({ plek: 'mars', titel: 'x' }).ok).toBe(false)
    expect(leesNotitieInvoer({ plek: 'pt', titel: '  ' }).ok).toBe(false)
    const goed = leesNotitieInvoer({ plek: 'pt', titel: ' Intake ', inhoud: 'tekst\r\n', vastgezet: true })
    expect(goed).toEqual({ ok: true, waarde: { plek: 'pt', titel: 'Intake', inhoud: 'tekst', vastgezet: true } })
  })
})

describe('het open vel', () => {
  it('maakt van de eerste regel de titel, de rest is inhoud', () => {
    expect(uitVel('\n  \n Sleutelkluis \nCode bij de manager\n\nEn verder  \n')).toEqual({ titel: 'Sleutelkluis', inhoud: 'Code bij de manager\n\nEn verder' })
    expect(uitVel('Alleen een titel')).toEqual({ titel: 'Alleen een titel', inhoud: '' })
    expect(uitVel(' \n\t\n')).toBeNull()
  })
  it('verliest nooit tekst, ook niet bij een lange eerste regel', () => {
    for (const vel of ['a', 'a\n\nb', 'a\n  b', 'x'.repeat(140), 'x'.repeat(141), `${'woord '.repeat(60).trim()}\nregel 2`, `${'x'.repeat(138)}😀😀`]) {
      const uit = uitVel(vel)
      expect(uit).not.toBeNull()
      expect(naarVel(uit!)).toBe(vel)
      expect(uit!.titel.length).toBeLessThanOrEqual(140)
      expect(uit!.titel.isWellFormed?.() ?? true).toBe(true)
      expect(leesNotitieInvoer({ plek: 'pt', ...uit }).ok).toBe(true)
    }
  })
})
