export type ToegangAntwoord = { ok: true; data: Record<string, unknown> } | { ok: false; fout: string }

/** POST naar /api/personeel/toegang/<actie>, met altijd een leesbare fout. */
export async function toegangPost(actie: string, gegevens: Record<string, unknown> = {}): Promise<ToegangAntwoord> {
  try {
    const r = await fetch(`/api/personeel/toegang/${actie}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(gegevens) })
    const data = (await r.json().catch(() => ({}))) as Record<string, unknown>
    return r.ok ? { ok: true, data } : { ok: false, fout: typeof data.fout === 'string' ? data.fout : 'Er ging iets mis. Probeer het opnieuw.' }
  } catch {
    return { ok: false, fout: 'Geen verbinding. Probeer het opnieuw.' }
  }
}
