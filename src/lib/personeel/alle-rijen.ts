// ─── Personeelsapp: alle rijen ophalen (PUUR) ───────────────────────────────
// De database geeft hoogstens 1000 rijen per vraag, zonder fout of melding.
// Deze helper vraagt door tot alles binnen is. De vraag zelf moet een VASTE
// volgorde hebben (sorteer als laatste op id), anders mist of dubbelt een rij.

export const PER_KEER = 1000
/** Vangnet tegen een eindeloze lus: 200 keer 1000 rijen. */
const HOOGSTENS = 200

/** Alle rijen, of null als er ergens een leesfout was (nooit een half antwoord). */
export async function alleRijen<T>(
  vraag: (van: number, tot: number) => PromiseLike<{ data: unknown[] | null; error: unknown }>,
): Promise<T[] | null> {
  const uit: T[] = []
  for (let keer = 0; keer < HOOGSTENS; keer++) {
    const van = keer * PER_KEER
    const { data, error } = await vraag(van, van + PER_KEER - 1)
    if (error || !Array.isArray(data)) return null
    for (const rij of data) uit.push(rij as T)
    if (data.length < PER_KEER) return uit
  }
  return null
}
