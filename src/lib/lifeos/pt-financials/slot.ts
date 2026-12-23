// ─── PT Financials — afgesloten maanden op slot (PUUR) ──────────────────────
// Een afgesloten maand verandert nooit meer vanzelf: geen import, factuur of
// tarief dat erin terugwerkt. Eerst (gelogd) heropenen, dan pas aanpassen.

/** Ligt deze dag in een afgesloten maand? */
export function inAfgeslotenMaand(dag: string, afgesloten: readonly string[]): boolean {
  return afgesloten.includes(dag.slice(0, 7))
}

/** Werkt iets dat vanaf deze dag geldt (zoals een tarief) terug in een afgesloten maand? */
export function raaktAfgesloten(vanaf: string, afgesloten: readonly string[]): string | null {
  const geraakt = afgesloten.filter((m) => m >= vanaf.slice(0, 7)).sort()
  return geraakt[0] ?? null
}

export function slotMelding(maand: string): string {
  const [j, m] = maand.split('-')
  return `${m}-${j} is afgesloten. Heropen die maand eerst (bij Rapportages) als dit echt moet.`
}
