// ─── Personeelsapp: vaste kleur per medewerker in het rooster (PUUR) ────────

export const KLEUREN = ['amber', 'blauw', 'groen', 'roze', 'turkoois', 'geel', 'lila', 'zand'] as const
export type Kleur = (typeof KLEUREN)[number]

export const KLEUR_LABEL: Record<Kleur, string> = {
  amber: 'Amber',
  blauw: 'Blauw',
  groen: 'Groen',
  roze: 'Roze',
  turkoois: 'Turkoois',
  geel: 'Geel',
  lila: 'Lila',
  zand: 'Zand',
}

export function isKleur(v: unknown): v is Kleur {
  return typeof v === 'string' && (KLEUREN as readonly string[]).includes(v)
}

/** Een vaste kleur voor wie nog geen kleur heeft: op volgorde van de lijst. */
export function standaardKleur(index: number): Kleur {
  return KLEUREN[((index % KLEUREN.length) + KLEUREN.length) % KLEUREN.length]
}
