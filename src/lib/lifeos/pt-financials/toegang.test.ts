import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join, relative } from 'node:path'
import { describe, expect, test } from 'vitest'
import { LINK_ROLLEN, zietFinancials } from '@/lib/lifeos/leads/links'

// Bewaker (besluit Kane 23-12-2026): PT Financials is alleen voor Kane en de
// eigenaren. Een PT'er of clubmanager ziet er NOOIT iets van. Deze test faalt
// als een pagina of API-route de controle vergeet, als de financiële tabellen
// ergens anders gelezen worden, of als een PT'er of clubmanager een tab krijgt.

const SRC = join(__dirname, '..', '..', '..')

function bestanden(map: string): string[] {
  try {
    return readdirSync(map).flatMap((naam) => {
      const pad = join(map, naam)
      return statSync(pad).isDirectory() ? bestanden(pad) : /\.(ts|tsx)$/.test(naam) && !/\.test\.tsx?$/.test(naam) ? [pad] : []
    })
  } catch {
    return []
  }
}

const rel = (p: string) => relative(SRC, p).split('\\').join('/')

describe('PT Financials: alleen Kane en de eigenaren', () => {
  test('alleen beheerder en eigenaar', () => {
    expect(LINK_ROLLEN.filter(zietFinancials)).toEqual(['eigenaar', 'beheerder'])
  })

  test('elke pagina controleert de toegang op de server', () => {
    const paginas = bestanden(join(SRC, 'app', '(hoofd)', '[pt]', 'financials')).filter((p) => /(page|layout)\.tsx$/.test(p))
    expect(paginas.length).toBeGreaterThan(0)
    for (const p of paginas) expect(readFileSync(p, 'utf8'), rel(p)).toMatch(/finPagina\(|finContext\(/)
  })

  test('elke API-route controleert de toegang op de server', () => {
    for (const p of bestanden(join(SRC, 'app', 'api', 'pt', '[code]', 'financials')).filter((x) => x.endsWith('route.ts'))) {
      const bron = readFileSync(p, 'utf8')
      // Lokale hulpfuncties die zelf finApi aanroepen tellen ook (bijv. `binnen`).
      const hulp = [...bron.matchAll(/^async function (\w+)\([\s\S]*?^\}/gm)].filter((m) => m[0].includes('await finApi(')).map((m) => m[1])
      const methodes = [...bron.matchAll(/^export async function (GET|POST|PUT|PATCH|DELETE)\([\s\S]*?^\}/gm)]
      expect(methodes.length, rel(p)).toBeGreaterThan(0)
      for (const m of methodes) {
        const ok = m[0].includes('await finApi(') || hulp.some((h) => m[0].includes(`await ${h}(`))
        expect(ok, `${rel(p)} ${m[1]}`).toBe(true)
      }
    }
  })

  test('de financiële tabellen worden alleen in de module gelezen', () => {
    const buiten = bestanden(SRC)
      .filter((p) => /from\('pt_fin_/.test(readFileSync(p, 'utf8')))
      .map(rel)
      .filter((p) => !p.startsWith('lib/lifeos/pt-financials/') && !p.startsWith('app/api/pt/[code]/financials/') && !p.startsWith('app/(hoofd)/[pt]/financials/') && !p.startsWith('components/lifeos/pt-financials/'))
    expect(buiten).toEqual([])
  })

  test('geen tab Financials voor PT\'ers en clubmanagers', () => {
    const nav = readFileSync(join(SRC, 'components', 'lifeos', 'pt-dashboard', 'PtNav.tsx'), 'utf8')
    const regel = (naam: string) => nav.split('\n').find((r) => r.startsWith(`const ${naam}: Item[] =`)) ?? ''
    for (const naam of ['ITEMS', 'CLUBMANAGER_ITEMS']) {
      expect(regel(naam), naam).not.toBe('')
      expect(regel(naam), naam).not.toMatch(/FINANCIALS|financials/)
    }
    expect(regel('EIGENAAR_ITEMS')).toMatch(/FINANCIALS/)
    expect(regel('BEHEERDER_ITEMS')).toMatch(/FINANCIALS/)
  })
})
