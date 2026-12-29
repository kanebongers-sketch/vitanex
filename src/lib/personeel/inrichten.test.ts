import { describe, expect, it } from 'vitest'
import { inrichtStand, leesStap, leesVestigingInvoer, leesWeek, openDagen, vestigingenLijst, zonderClubmanager, type VestigingGegevens } from './inrichten'
import { VESTIGINGEN } from './vestigingen'

const WEEK = { 1: ['06:00', '23:00'], 2: ['06:00', '23:00'], 6: ['08:00', '16:00'] }

function vest(v: (typeof VESTIGINGEN)[number], extra: Partial<VestigingGegevens> = {}): VestigingGegevens {
  return { vestiging: v, adres: 'Straat 1', telefoon: null, email: null, openingstijden: leesWeek(WEEK), bemand: {}, gecontroleerdOp: '2026-12-29T10:00:00Z', ...extra }
}

describe('leesWeek', () => {
  it('neemt geldige dagen over en laat foute weg', () => {
    const w = leesWeek({ 1: ['06:00', '23:00'], 2: ['23:00', '06:00'], 3: ['x', '10:00'], 9: ['06:00', '07:00'], 4: ['07:00:00', '22:00'] })
    expect(w).toEqual({ 1: ['06:00', '23:00'], 4: ['07:00', '22:00'] })
    expect(openDagen(w)).toBe(2)
  })
  it('geeft een lege week bij rommel', () => {
    expect(leesWeek(null)).toEqual({})
    expect(leesWeek([1, 2])).toEqual({})
  })
})

describe('leesVestigingInvoer', () => {
  const basis = { vestiging: 'someren', adres: ' Straat 1 ', telefoon: '040 123 4567', email: 'Someren@FitFactory.nl', openingstijden: WEEK, bemand: { 1: ['08:00', '21:30'] } }

  it('maakt de invoer schoon', () => {
    const r = leesVestigingInvoer(basis)
    expect(r.ok).toBe(true)
    if (!r.ok) return
    expect(r.waarde.adres).toBe('Straat 1')
    expect(r.waarde.email).toBe('someren@fitfactory.nl')
    expect(r.waarde.bemand).toEqual({ 1: ['08:00', '21:30'] })
    expect(r.waarde.bevestigen).toBe(false)
  })
  it('een lege dag is dicht', () => {
    const r = leesVestigingInvoer({ ...basis, openingstijden: { ...WEEK, 7: ['', ''] } })
    expect(r.ok && r.waarde.openingstijden[7]).toBe(undefined)
  })
  it('weigert een halve dag of dicht voor open', () => {
    expect(leesVestigingInvoer({ ...basis, openingstijden: { 1: ['06:00', ''] } })).toMatchObject({ ok: false, fout: expect.stringContaining('beide tijden') })
    expect(leesVestigingInvoer({ ...basis, openingstijden: { 1: ['23:00', '06:00'] } })).toMatchObject({ ok: false, fout: expect.stringContaining('na de begintijd') })
  })
  it('bemande uren moeten binnen de openingstijden vallen', () => {
    expect(leesVestigingInvoer({ ...basis, bemand: { 1: ['05:00', '10:00'] } })).toMatchObject({ ok: false, fout: expect.stringContaining('buiten de openingstijden') })
    expect(leesVestigingInvoer({ ...basis, bemand: { 3: ['08:00', '10:00'] } })).toMatchObject({ ok: false })
  })
  it('weigert foute contactgegevens en een onbekende vestiging', () => {
    expect(leesVestigingInvoer({ ...basis, email: 'geen-adres' }).ok).toBe(false)
    expect(leesVestigingInvoer({ ...basis, telefoon: 'bel me' }).ok).toBe(false)
    expect(leesVestigingInvoer({ ...basis, vestiging: 'eindhoven' }).ok).toBe(false)
  })
  it('bevestigen kan alleen met adres en openingstijden', () => {
    expect(leesVestigingInvoer({ ...basis, bevestigen: true }).ok).toBe(true)
    expect(leesVestigingInvoer({ ...basis, adres: '', bevestigen: true })).toMatchObject({ ok: false, fout: 'Nog niet compleet: adres.' })
    expect(leesVestigingInvoer({ ...basis, openingstijden: {}, bemand: {}, bevestigen: true })).toMatchObject({ ok: false, fout: 'Nog niet compleet: openingstijden.' })
  })
})

describe('inrichtStand', () => {
  const alle = VESTIGINGEN.map((v) => vest(v))
  const team = VESTIGINGEN.map((v) => ({ laag: 'clubmanager', vestigingen: [v] }))
  const taken = Object.fromEntries(VESTIGINGEN.map((v) => [v, 3]))

  it('alles af als alles er staat', () => {
    const s = inrichtStand(alle, team, taken)
    expect(s.vestigingen.af && s.team.af && s.taken.af).toBe(true)
    expect(s.vestigingen.stand).toBe('8 van 8 bevestigd')
  })
  it('noemt per vestiging wat er open staat', () => {
    const s = inrichtStand(
      [vest('budel', { gecontroleerdOp: null }), vest('someren', { adres: null, gecontroleerdOp: null })],
      [{ laag: 'trainer', vestigingen: ['someren'] }],
      { budel: 42 },
    )
    expect(s.vestigingen.open.budel).toBe('nog bevestigen')
    expect(s.vestigingen.open.someren).toBe('mist adres')
    expect(s.vestigingen.open.bladel).toBe('nog niets ingevuld')
    expect(s.vestigingen.af).toBe(false)
    expect(s.team.open.someren).toBeUndefined()
    expect(s.team.stand).toBe('1 medewerker, 1 van 8 vestigingen bezet')
    expect(s.taken.open.budel).toBeUndefined()
    expect(s.taken.open.someren).toBe('nog geen taken')
  })
})

describe('hulpjes', () => {
  it('leesStap valt terug op vestigingen', () => {
    expect(leesStap('team')).toBe('team')
    expect(leesStap(['taken'])).toBe('taken')
    expect(leesStap('leden')).toBe('vestigingen')
  })
  it('zonderClubmanager en vestigingenLijst', () => {
    const z = zonderClubmanager([{ laag: 'clubmanager', vestigingen: ['budel', 'bergeijk', 'someren', 'boschdijk', 'tongelre', 'eersel'] }])
    expect(z).toEqual(['oisterwijk', 'bladel'])
    expect(vestigingenLijst(z)).toBe('Oisterwijk en Bladel')
    expect(vestigingenLijst(['budel', 'someren', 'bladel'])).toBe('Budel, Someren en Bladel')
    expect(vestigingenLijst([])).toBe('')
  })
})
