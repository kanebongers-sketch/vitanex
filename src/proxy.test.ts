import { describe, expect, it } from 'vitest'
import { NextRequest } from 'next/server'
import { proxy } from './proxy'

// AI Your Gym staat offline (besluit Kane 29-12-2026): elk adres op aiyourgym.com
// is een kale 404, ook met de oude schakelaars aan.

function verzoek(adres: string): NextRequest {
  const url = new URL(adres)
  return new NextRequest(url, { headers: { host: url.host } })
}

describe('proxy: AI Your Gym offline', () => {
  it('aiyourgym.com, www en een sportschool geven een 404 zonder doorverwijzing', async () => {
    for (const adres of ['https://aiyourgym.com/', 'https://www.aiyourgym.com/prijzen', 'https://aiyourgym.com/budel/club', 'https://budel.aiyourgym.com/mijn', 'https://aiyourgym.com/api/club/menu/tellers']) {
      const res = await proxy(verzoek(adres))
      expect(res.status).toBe(404)
      expect(res.headers.get('location')).toBeNull()
      expect(res.headers.get('x-robots-tag')).toBe('noindex, nofollow')
    }
  })

  it('fitfactorypt.nl gaat gewoon door', async () => {
    const res = await proxy(verzoek('https://fitfactorypt.nl/kane'))
    expect(res.status).toBe(200)
  })
})
