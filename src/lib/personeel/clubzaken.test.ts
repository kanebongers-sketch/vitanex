import { describe, expect, it } from 'vitest'
import { leesBedrag, leesClubzaak, leesRoute, meldingMail, openPerSoort, routesVoorAlle, sorteer, type Clubzaak } from './clubzaken'

const z = (id: string, o: Partial<Clubzaak> = {}): Clubzaak => ({
  id, vestiging: 'someren', soort: 'facilitair', titel: id, omschrijving: '', bedragCent: null, datum: null, urgent: false,
  status: 'open', reactie: null, door: null, afgehandeldDoor: null, aangemaaktOp: '2026-12-01T10:00:00Z', ...o,
})

describe('clubzaken', () => {
  it('leest bedragen in euro', () => {
    expect(leesBedrag('12,50')).toBe(1250)
    expect(leesBedrag('€ 7')).toBe(700)
    expect(leesBedrag('3.05')).toBe(305)
    expect(leesBedrag('0')).toBeNull()
    expect(leesBedrag('12,555')).toBeNull()
    expect(leesBedrag('abc')).toBeNull()
  })
  it('zet urgente open zaken bovenaan en afgehandelde onderaan', () => {
    const lijst = sorteer([z('klaar', { status: 'klaar', aangemaaktOp: '2026-12-09T10:00:00Z' }), z('gewoon'), z('urgent', { urgent: true })])
    expect(lijst.map((x) => x.id)).toEqual(['urgent', 'gewoon', 'klaar'])
  })
  it('telt open zaken per soort', () => {
    const t = openPerSoort([z('a'), z('b', { soort: 'klacht', status: 'bezig' }), z('c', { status: 'klaar' })])
    expect(t).toEqual({ facilitair: 1, inkoop: 0, declaratie: 0, klacht: 1 })
  })
  it('eist bedrag en datum bij een declaratie', () => {
    expect(leesClubzaak({ vestiging: 'someren', soort: 'declaratie', titel: 'Batterijen' }).ok).toBe(false)
    const goed = leesClubzaak({ vestiging: 'someren', soort: 'declaratie', titel: 'Batterijen', bedrag: '9,99', datum: '2026-12-20' })
    expect(goed.ok && goed.waarde.bedragCent).toBe(999)
  })
  it('negeert bedrag bij andere soorten', () => {
    const r = leesClubzaak({ vestiging: 'budel', soort: 'facilitair', titel: 'Loopband 3 kapot', bedrag: '50', urgent: true })
    expect(r.ok && r.waarde).toMatchObject({ bedragCent: null, datum: null, urgent: true })
    expect(leesClubzaak({ vestiging: 'pt', soort: 'facilitair', titel: 'x' }).ok).toBe(false)
  })
  it('leest een route met adressen en behandelaars', () => {
    const r = leesRoute({ soort: 'inkoop', emails: 'Inkoop@fitfactory.nl, inkoop@fitfactory.nl;  ', behandelaars: ['68837ba2-bf5e-4f34-94f9-4bd813c0d0ac', 'x'] })
    expect(r).toEqual({ ok: true, waarde: { soort: 'inkoop', emails: ['inkoop@fitfactory.nl'], behandelaars: ['68837ba2-bf5e-4f34-94f9-4bd813c0d0ac'] } })
    expect(leesRoute({ soort: 'inkoop', emails: 'geen-adres' }).ok).toBe(false)
    expect(leesRoute({ soort: 'inkoop', emails: 'a@b.nl c@d.nl e@f.nl g@h.nl i@j.nl k@l.nl' }).ok).toBe(false)
  })
  it('vult ontbrekende routes leeg aan', () => {
    const r = routesVoorAlle([{ soort: 'klacht', behandelaars: [], emails: ['a@b.nl'] }])
    expect(r.klacht.emails).toEqual(['a@b.nl'])
    expect(r.facilitair).toEqual({ soort: 'facilitair', behandelaars: [], emails: [] })
  })
  it('maakt een mail met spoed in het onderwerp', () => {
    const m = meldingMail({ vestiging: 'someren', soort: 'facilitair', titel: 'Loopband kapot', omschrijving: '', bedragCent: null, datum: null, urgent: true, door: 'Kane' }, 'Someren', 'https://x/y')
    expect(m.onderwerp).toBe('SPOED: Facilitair Someren: Loopband kapot')
    expect(m.tekst).toContain('https://x/y')
  })
})
