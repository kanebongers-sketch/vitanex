// Een verzoek naar de PT Financials-API; geeft de foutmelding van de server terug, of null.

export async function finPost(url: string, body: unknown, methode: 'POST' | 'DELETE' = 'POST'): Promise<string | null> {
  const res = await fetch(url, { method: methode, headers: { 'Content-Type': 'application/json' }, body: methode === 'POST' ? JSON.stringify(body) : undefined }).catch(() => null)
  if (res?.ok) return null
  const j: unknown = res ? await res.json().catch(() => null) : null
  const f = typeof j === 'object' && j !== null ? (j as { fout?: unknown }).fout : null
  return typeof f === 'string' ? f : 'Opslaan is niet gelukt.'
}
