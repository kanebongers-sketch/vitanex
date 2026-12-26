import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join, relative } from 'node:path'
import { describe, expect, test } from 'vitest'
import { NAV } from '@/components/lifeos/pt-dashboard/nav-items'
import { LINK_ROLLEN, kijktMee, magAandachtspuntenBeheren, magGroeiplanAanpassen, zietCoach, zietDossiers, zietClubcheck, zietFinancials, zietGeld, zietKleding, zietUren, geeftUrenDoor } from './links'

// Bewaker rechten PT-app (besluit Kane 26-12-2026: "Rechten moeten ook strak
// zijn"). Faalt als een API-route of pagina de toegangscontrole vergeet, of als
// een rol ineens meer mag dan afgesproken.

const SRC = join(__dirname, '..', '..', '..')
const API = join(SRC, 'app', 'api', 'pt', '[code]')
const PAGINAS = join(SRC, 'app', '(hoofd)', '[pt]')

function bestanden(map: string): string[] {
  return readdirSync(map).flatMap((naam) => {
    const pad = join(map, naam)
    return statSync(pad).isDirectory() ? bestanden(pad) : [pad]
  })
}
const rel = (p: string) => relative(SRC, p).split('\\').join('/')

/** Wie wat mag, als tabel: elke wijziging hierin is een bewuste keuze van Kane. */
const AFSPRAAK = {
  zietGeld: ['eigenaar', 'beheerder'],
  zietDossiers: ['pt', 'eigenaar', 'beheerder'],
  zietKleding: ['eigenaar', 'beheerder'],
  zietCoach: ['eigenaar', 'beheerder'],
  zietFinancials: ['eigenaar', 'beheerder'],
  zietClubcheck: ['eigenaar', 'beheerder'],
  zietUren: ['pt', 'eigenaar', 'beheerder'],
  geeftUrenDoor: ['pt'],
  magGroeiplanAanpassen: ['eigenaar', 'beheerder'],
  magAandachtspuntenBeheren: ['beheerder'],
  kijktMee: ['eigenaar', 'beheerder', 'clubmanager'],
} as const

const REGELS = { zietGeld, zietDossiers, zietKleding, zietCoach, zietFinancials, zietClubcheck, zietUren, geeftUrenDoor, magGroeiplanAanpassen, magAandachtspuntenBeheren, kijktMee }

/** Routes zonder sessie: inloggen, wachtwoord wijzigen, maillink aanvragen en gebruiken, uitloggen. Die zoeken alleen de link op. */
const ZONDER_SESSIE = new Set([
  'app/api/pt/[code]/inloggen/route.ts', 'app/api/pt/[code]/wachtwoord/route.ts', 'app/api/pt/[code]/maillink/route.ts', 'app/api/pt/[code]/eerste-keer/route.ts',
  'app/api/pt/[code]/nieuw-wachtwoord/route.ts', 'app/api/pt/[code]/uitloggen/route.ts',
])
const MET_SESSIE = /await (ingelogdeLink|klantToegang|leadToegang|nieuwToegang|finApi)\(/

describe('PT-app: rechten per rol', () => {
  test.each(Object.entries(AFSPRAAK))('%s', (regel, rollen) => {
    expect(LINK_ROLLEN.filter(REGELS[regel as keyof typeof REGELS])).toEqual([...rollen].sort((a, b) => LINK_ROLLEN.indexOf(a) - LINK_ROLLEN.indexOf(b)))
  })

  test('elke API-methode controleert de sessie op de server', () => {
    const routes = bestanden(API).filter((p) => p.endsWith('route.ts') && !rel(p).includes('/financials/'))
    expect(routes.length).toBeGreaterThan(10)
    for (const p of routes) {
      const bron = readFileSync(p, 'utf8')
      const hulp = [...bron.matchAll(/^async function (\w+)\([\s\S]*?^\}/gm)].filter((m) => MET_SESSIE.test(m[0])).map((m) => m[1])
      const methodes = [...bron.matchAll(/^export async function (GET|POST|PUT|PATCH|DELETE)\([\s\S]*?^\}/gm)]
      expect(methodes.length, rel(p)).toBeGreaterThan(0)
      for (const m of methodes) {
        if (ZONDER_SESSIE.has(rel(p))) {
          expect(m[0], `${rel(p)} ${m[1]}`).toMatch(/await linkVoor\(/)
          continue
        }
        const ok = MET_SESSIE.test(m[0]) || hulp.some((h) => m[0].includes(`await ${h}(`))
        expect(ok, `${rel(p)} ${m[1]}: geen sessiecontrole`).toBe(true)
      }
    }
  })

  test('wie meekijkt mag alleen schrijven waar de route zelf de rol controleert', () => {
    for (const p of bestanden(API).filter((x) => x.endsWith('route.ts'))) {
      const bron = readFileSync(p, 'utf8')
      if (!bron.includes('eigenaarMag: true')) continue
      // Een GET op een document mag iedereen; schrijven vraagt een eigen rolcontrole.
      const schrijft = /export async function (POST|PUT|PATCH|DELETE)\(/.test(bron)
      if (schrijft) expect(bron, rel(p)).toMatch(/mag[A-Z]\w*\(|rol !== 'beheerder'|rol === 'beheerder'|ziet[A-Z]\w*\(/)
    }
  })

  test('pagina\'s voor een beperkte groep geven anderen een 404', () => {
    const regels: Record<string, RegExp> = {
      'coach/page.tsx': /zietCoach\(/,
      'kleding/page.tsx': /zietKleding\(/,
      'clubcheck/page.tsx': /zietClubcheck\(/,
      'uren/page.tsx': /zietUren\(/,
      'uren/doorgeven/page.tsx': /geeftUrenDoor\(/,
      'clubcheck/nieuw/page.tsx': /rol !== 'beheerder'/,
      'clubcheck/[id]/page.tsx': /zietClubcheck\(/,
      'beheer/page.tsx': /rol !== 'beheerder'|magAandachtspuntenBeheren\(/,
      'team/[id]/page.tsx': /kijktMee\(/,
      'klanten/[id]/page.tsx': /zietDossiers\(/,
      'wachtwoord/page.tsx': /rol === 'beheerder'/,
    }
    for (const [pad, regel] of Object.entries(regels)) {
      const bron = readFileSync(join(PAGINAS, pad), 'utf8')
      expect(bron, pad).toMatch(regel)
      expect(bron, pad).toMatch(/notFound\(\)/)
    }
  })

  test('de navigatie toont alleen wat de rol mag', () => {
    const paden = (rol: keyof typeof NAV) => [...NAV[rol].vast, ...NAV[rol].meer].map((i) => i.pad)
    for (const rol of LINK_ROLLEN) {
      expect(paden(rol).includes('/coach'), `${rol} coach`).toBe(zietCoach(rol))
      expect(paden(rol).includes('/financials'), `${rol} financials`).toBe(zietFinancials(rol))
      expect(paden(rol).includes('/clubcheck'), `${rol} club check`).toBe(zietClubcheck(rol))
      expect(paden(rol).includes('/uren'), `${rol} uren`).toBe(zietUren(rol))
      expect(paden(rol).includes('/beheer'), `${rol} beheer`).toBe(magAandachtspuntenBeheren(rol))
      // Kleding: eigenaren als tab, Kane via Beheer.
      if (!zietKleding(rol)) expect(paden(rol), `${rol} kleding`).not.toContain('/kleding')
      expect(NAV[rol].vast, `${rol}: vier vaste tabs`).toHaveLength(4)
    }
  })
})
