// ─── Personeelsapp: een verzoek lezen (SERVER-ONLY) ─────────────────────────

/** Groter dan het langste protocol hoeft een verzoek nooit te zijn. */
const MAX_TEKENS = 64_000

/**
 * Het netwerk van de bezoeker, voor het remmen van inlogpogingen. Cloudflare
 * (voor Render) zet cf-connecting-ip zelf; de eerste waarde van X-Forwarded-For
 * kan de bezoeker verzinnen en telt daarom alleen als die kop ontbreekt. Bij
 * IPv6 telt het netwerk (/64), want een toestel kiest daarbinnen vrij.
 */
export function netwerkVan(req: Request): string {
  const ip = req.headers.get('cf-connecting-ip')?.trim() || req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'onbekend'
  return ip.includes(':') && !ip.includes('.') ? ip.toLowerCase().split(':').slice(0, 4).join(':') : ip
}

/** De JSON uit het verzoek; null = te groot of geen geldige JSON. */
export async function leesBody(req: Request): Promise<unknown> {
  if (Number(req.headers.get('content-length') ?? 0) > MAX_TEKENS) return null
  try {
    const tekst = await req.text()
    return tekst.length > MAX_TEKENS ? null : (JSON.parse(tekst) as unknown)
  } catch {
    return null
  }
}
