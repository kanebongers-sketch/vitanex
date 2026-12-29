// ─── AI Your Gym offline (PUUR) ─────────────────────────────────────────────
/**
 * AI Your Gym staat offline (besluit Kane 29-12-2026): aiyourgym.com, www en elk
 * subdomein geven een kale 404. De code staat in het archief (vitanex-archief),
 * de gegevens (club_*, ayg_*) blijven in de database.
 */
export function isAiyourgymHost(host: string | null | undefined): boolean {
  const h = (host ?? '').split(':')[0].toLowerCase()
  return h === 'aiyourgym.com' || h.endsWith('.aiyourgym.com') || h === 'aiyourgym.localhost' || h.endsWith('.aiyourgym.localhost')
}
