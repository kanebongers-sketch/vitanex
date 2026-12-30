import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { NextRequest } from 'next/server'

// De korte adressen van de personeelsapp: alleen als die live staat, en nooit
// op een ander domein (aiyourgym.com heeft ook /budel).

async function ga(host: string, pad: string) {
  const { proxy } = await import('./proxy')
  const r = await proxy(new NextRequest(`https://${host}${pad}`, { headers: { host } }))
  return { status: r.status, naar: r.headers.get('location'), pagina: r.headers.get('x-middleware-rewrite') }
}

beforeEach(() => {
  vi.resetModules()
  vi.stubEnv('FIT_FACTORY_DOMEIN_ACTIEF', '1')
  vi.stubEnv('NEXT_PUBLIC_PERSONEEL_LIVE', '1')
})
afterEach(() => vi.unstubAllEnvs())

describe('personeelsapp in de proxy', () => {
  it('fitfactorypt.nl/budel opent de clubpagina', async () => {
    expect((await ga('fitfactorypt.nl', '/budel/taken?dag=2027-01-05')).pagina).toContain('/testomgeving/budel/taken?dag=2027-01-05')
    expect((await ga('fitfactorypt.nl', '/personeel')).pagina).toMatch(/\/testomgeving$/)
  })
  it('oude testadressen gaan naar het korte adres', async () => {
    const r = await ga('fitfactorypt.nl', '/testomgeving/budel/taken?x=1')
    expect([r.status, r.naar]).toEqual([307, 'https://fitfactorypt.nl/budel/taken?x=1'])
  })
  it('zolang de app niet live is verandert er niets', async () => {
    vi.stubEnv('NEXT_PUBLIC_PERSONEEL_LIVE', '')
    expect((await ga('fitfactorypt.nl', '/budel')).pagina ?? '').not.toContain('testomgeving')
    expect((await ga('fitfactorypt.nl', '/testomgeving')).naar).toBeNull()
  })
  it('PT-pagina\'s en andere domeinen blijven zoals ze zijn', async () => {
    expect((await ga('fitfactorypt.nl', '/kane')).pagina ?? '').not.toContain('testomgeving')
    for (const host of ['aiyourgym.com', 'releasev.nl', 'mentaforce.nl']) {
      const r = await ga(host, '/budel')
      expect(`${r.pagina ?? ''}${r.naar ?? ''}`, host).not.toContain('testomgeving')
    }
  })
})
