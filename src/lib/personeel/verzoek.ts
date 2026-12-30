// ─── Personeelsapp: een verzoek lezen (SERVER-ONLY) ─────────────────────────

/** Groter dan het langste protocol hoeft een verzoek nooit te zijn. */
const MAX_TEKENS = 64_000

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
