import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { kiesClub, menuBoek, menuClub, testSessie } from './club-keuze'
import { LAGEN, ONDERDELEN } from './lagen'
import { INLOG_PAD, appPad, isPerClub, vertaalPad, type Pagina } from './paden'
import { GERESERVEERD } from '@/lib/lifeos/leads/leads'
import { PLEKKEN } from './notities'
import { VESTIGINGEN } from './vestigingen'

const regio = testSessie('regio')
const manager = testSessie('clubmanager')

describe('adressen', () => {
  it('de club staat in het pad', () => {
    expect(appPad(null, null)).toBe('/testomgeving')
    expect(appPad(null, 'budel')).toBe('/testomgeving/budel')
    expect(appPad('notities', 'budel')).toBe('/testomgeving/budel/notities')
    expect(appPad('notities', 'pt', { q: 'a b' })).toBe('/testomgeving/pt/notities?q=a+b')
  })
  it('live is het adres kort', () => {
    expect(appPad(null, null, {}, true)).toBe('/personeel')
    expect(appPad(null, 'budel', {}, true)).toBe('/budel')
    expect(appPad('notities', 'budel', { q: 'x' }, true)).toBe('/budel/notities?q=x')
    expect(appPad('notities', 'pt', {}, true)).toBe('/personeel/pt/notities')
    expect(appPad('beheer', 'budel', {}, true)).toBe('/personeel/beheer')
  })
  it('elk live adres komt via de proxy uit bij dezelfde pagina', () => {
    for (const p of [null, 'inrichten', ...ONDERDELEN] as Pagina[]) {
      for (const c of [null, ...PLEKKEN]) {
        expect(vertaalPad(appPad(p, c, {}, true), true)).toEqual({ soort: 'herschrijven', pad: appPad(p, c, {}, false) })
        expect(vertaalPad(appPad(p, c, {}, false), true)).toEqual({ soort: 'omleiden', pad: appPad(p, c, {}, true) })
      }
    }
  })
  it('de proxy raakt niets anders aan, en doet niets zolang de app niet live is', () => {
    for (const x of ['/', '/kane', '/budels', '/login', '/api/personeel/taken', INLOG_PAD, '/Budel']) expect(vertaalPad(x, true), x).toBeNull()
    expect(vertaalPad('/budel', false)).toBeNull()
  })
  it('geen PT-pagina kan het adres van een club of de personeelsapp krijgen', () => {
    for (const x of [...VESTIGINGEN, 'personeel']) expect(GERESERVEERD.has(x), x).toBe(true)
  })
  it('beheer heeft nooit een club', () => {
    expect(appPad('beheer', 'budel')).toBe('/testomgeving/beheer')
  })
  it('een club heet nooit als een onderdeel', () => {
    for (const v of VESTIGINGEN) expect([...ONDERDELEN, 'inrichten']).not.toContain(v)
  })
})

describe('kiesClub', () => {
  it('regio opent elke club en het overzicht', () => {
    expect(kiesClub(regio, 'uren', undefined, {})).toEqual({ soort: 'open', club: null })
    for (const v of VESTIGINGEN) expect(kiesClub(regio, 'uren', v, {})).toEqual({ soort: 'open', club: v })
  })
  it('een andere club dan de eigen is een 404, voor elke laag en elk onderdeel', () => {
    for (const laag of LAGEN.filter((l) => l !== 'regio')) {
      for (const o of [null, ...ONDERDELEN]) {
        for (const p of PLEKKEN.filter((x) => x !== 'someren' && x !== 'pt')) expect(kiesClub(testSessie(laag), o, p, {})).toEqual({ soort: 'weg' })
      }
    }
  })
  it('een onbekende club is een 404', () => {
    for (const s of ['xyz', 'Budel', '', '..']) expect(kiesClub(regio, 'uren', s, {})).toEqual({ soort: 'weg' })
  })
  it('pt is alleen een notitieboek, voor regio en trainers', () => {
    expect(kiesClub(regio, 'notities', 'pt', {})).toEqual({ soort: 'open', club: 'pt' })
    expect(kiesClub(testSessie('pt'), 'notities', 'pt', {})).toEqual({ soort: 'open', club: 'pt' })
    expect(kiesClub(testSessie('trainer'), 'notities', 'pt', {})).toEqual({ soort: 'weg' })
    expect(kiesClub(manager, 'notities', 'pt', {})).toEqual({ soort: 'weg' })
    expect(kiesClub(regio, 'uren', 'pt', {})).toEqual({ soort: 'weg' })
  })
  it('de notities van een club zijn voor de regio een 404, het menu wijst naar PT', () => {
    for (const v of VESTIGINGEN) expect(kiesClub(regio, 'notities', v, {})).toEqual({ soort: 'weg' })
    expect(menuBoek(regio, 'budel')).toBe('pt')
    expect(menuBoek(manager, 'someren')).toBe('someren')
  })
  it('zonder club gaat iedereen onder de regio naar de eigen club', () => {
    expect(kiesClub(manager, 'taken', undefined, { als: 'clubmanager', dag: '2026-12-30' })).toEqual({ soort: 'door', naar: '/testomgeving/someren/taken?dag=2026-12-30' })
    expect(kiesClub({ ...manager, vestigingen: [] }, 'taken', undefined, {})).toEqual({ soort: 'weg' })
  })
  it('oude adressen gaan naar het nieuwe adres', () => {
    expect(kiesClub(regio, 'clubzaken', undefined, { vestiging: 'budel', soort: 'inkoop' })).toEqual({ soort: 'door', naar: '/testomgeving/budel/clubzaken?soort=inkoop' })
    expect(kiesClub(regio, 'notities', undefined, { plek: 'pt' })).toEqual({ soort: 'door', naar: '/testomgeving/pt/notities' })
    expect(kiesClub(regio, 'notities', undefined, { vestiging: 'xyz' })).toEqual({ soort: 'door', naar: '/testomgeving/pt/notities' })
  })
  it('beheer stuurt nooit door (geen lus) en bestaat niet per club', () => {
    expect(kiesClub(manager, 'beheer', undefined, { vestiging: 'budel' })).toEqual({ soort: 'open', club: null })
    expect(kiesClub(regio, 'beheer', 'budel', {})).toEqual({ soort: 'weg' })
  })
  it('het menu wijst nooit naar een club van een ander', () => {
    expect(menuClub(manager, 'budel')).toBe('someren')
    expect(menuClub(regio, 'budel')).toBe('budel')
    expect(menuClub(regio, 'pt')).toBeNull()
  })
})

describe('pagina\'s', () => {
  const map = join(process.cwd(), 'src/app/(hoofd)/testomgeving')
  const paginas: Pagina[] = [null, 'inrichten', ...ONDERDELEN]
  it('elke pagina bestaat als overzicht en per club', () => {
    for (const p of paginas) {
      expect(existsSync(join(map, p ?? '', 'page.tsx')), `${p}`).toBe(true)
      expect(existsSync(join(map, '[vestiging]', p ?? '', 'page.tsx')), `${p} per club`).toBe(isPerClub(p))
    }
  })
  it('elke pagina begint bij openPagina met de eigen naam', () => {
    for (const p of paginas) {
      expect(readFileSync(join(map, p ?? '', 'page.tsx'), 'utf8')).toContain(`await openPagina(props, ${p ? `'${p}'` : 'null'})`)
    }
  })
  it('links komen uit paden.ts, nergens een los adres', () => {
    const bron = ['src/app/(hoofd)/testomgeving', 'src/components/personeel', 'src/lib/personeel']
    for (const b of bron) {
      for (const f of readdirSync(join(process.cwd(), b), { recursive: true, encoding: 'utf8' })) {
        if (!/\.tsx?$/.test(f) || /\.test\.ts$|paden\.ts$/.test(f)) continue
        const code = readFileSync(join(process.cwd(), b, f), 'utf8').replace(/^\s*\/\/.*$/gm, '')
        expect(/['"`/]testomgeving[/'"`?]/.test(code), f).toBe(false)
      }
    }
  })
})
