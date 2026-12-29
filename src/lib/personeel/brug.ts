// ─── Personeelsapp: AI Your Gym op fitfactorypt.nl (PUUR) ───────────────────
// Besluit Kane 29-12-2026: de personeelsapp op fitfactorypt.nl gebruikt AI Your
// Gym zelf (rooster, uren, taken en poetsroosters, prikbord, leads, team). Op
// fitfactorypt.nl telt de beheerder-sessie van de PT-app (alleen Kane) als
// toegang tot Club, en dan alleen voor de sportschool Fit Factory. Op
// aiyourgym.com verandert er niets.

/** Draait dit verzoek op het domein van de personeelsapp (of lokaal)? Nooit op aiyourgym.com. */
export function isPersoneelsappHost(host: string | null | undefined): boolean {
  const h = (host ?? '').toLowerCase().replace(/:\d+$/, '')
  return h === 'fitfactorypt.nl' || h === 'www.fitfactorypt.nl' || h === 'localhost' || h === '127.0.0.1'
}

/** Waar elk onderdeel van de personeelsapp in AI Your Gym werkt (null = nog niet in AI Your Gym). */
export const CLUB_PAD = {
  rooster: '/club/personeel?tab=week',
  uren: '/club/personeel?tab=uren',
  taken: '/club/taken',
  smartcom: '/club/prikbord',
  pt: null,
  afwezig: '/club/personeel?tab=team',
  team: '/club/beheer/team',
  vestigingen: '/club/beheer',
  beheer: '/club/beheer',
} as const
