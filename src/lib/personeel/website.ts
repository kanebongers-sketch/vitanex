// ─── Personeelsapp: een pagina van fitfactory.nl ophalen (SERVER-ONLY) ──────

import { leesWebpagina, webUrl, type Clubpagina, type Uitleg, type Websleutel } from './webinfo'

const WACHT_MS = 8_000
const MAX_TEKENS = 3_000_000

/** Haalt een pagina op en leest hem met `lees`. Null = niet bereikbaar of een andere opbouw. */
export async function haalEnLees<T>(url: string, wat: string, lees: (html: string) => T | null): Promise<T | null> {
  try {
    const r = await fetch(url, { cache: 'no-store', signal: AbortSignal.timeout(WACHT_MS), headers: { accept: 'text/html' } })
    if (!r.ok) throw new Error(`status ${r.status}`)
    const html = await r.text()
    const uit = html.length > MAX_TEKENS ? null : lees(html)
    if (!uit) throw new Error('pagina niet leesbaar')
    return uit
  } catch (e) {
    console.error(`[personeel] ${wat} ophalen mislukt:`, e instanceof Error ? e.message : 'onbekend')
    return null
  }
}

export function haalPagina(s: Websleutel): Promise<Clubpagina | Uitleg[] | null> {
  return haalEnLees(webUrl(s), `webinfo ${s}`, (html) => leesWebpagina(s, html))
}
