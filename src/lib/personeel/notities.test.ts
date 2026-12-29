import { describe, expect, it } from 'vitest'
import { PLEKKEN, leesNotitieInvoer, plekkenVan, sorteer, voorbeeld, zoek, type Notitie } from './notities'

const n = (id: string, o: Partial<Notitie> = {}): Notitie => ({ id, plek: 'someren', titel: id, inhoud: '', vastgezet: false, door: null, bijgewerktOp: '2026-12-01T10:00:00Z', ...o })

describe('notities', () => {
  it('heeft 8 vestigingen plus PT als plek', () => {
    expect(PLEKKEN).toHaveLength(9)
    expect(PLEKKEN).toContain('pt')
  })
  it('geeft elke laag de juiste notitieboeken', () => {
    expect(plekkenVan('regio', 'someren')).toHaveLength(9)
    expect(plekkenVan('clubmanager', 'someren')).toEqual(['someren'])
    expect(plekkenVan('trainer', 'someren')).toEqual(['someren', 'pt'])
    expect(plekkenVan('clubcomputer', 'someren')).toEqual(['someren'])
  })
  it('zet vastgezette notities bovenaan, daarna de nieuwste', () => {
    const lijst = sorteer([n('a'), n('b', { bijgewerktOp: '2026-12-02T10:00:00Z' }), n('c', { vastgezet: true })])
    expect(lijst.map((x) => x.id)).toEqual(['c', 'b', 'a'])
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
