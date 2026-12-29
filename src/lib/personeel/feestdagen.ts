// ─── Personeelsapp: Nederlandse feestdagen (puur) ───────────────────────────
// De officiele feestdagen plus oudejaarsdag (geen feestdag, maar de clubs
// sluiten vaak eerder). Pasen volgens de gregoriaanse rekenregel; Koningsdag
// schuift naar zaterdag 26 april als 27 april op een zondag valt.
// Bevrijdingsdag staat er elk jaar in (vrije dag is alleen in lustrumjaren).

export interface Feestdag {
  datum: string
  naam: string
}

function iso(j: number, m: number, d: number): string {
  return new Date(Date.UTC(j, m - 1, d)).toISOString().slice(0, 10)
}

/** Eerste Paasdag (maand 3 of 4). */
export function pasen(jaar: number): string {
  const a = jaar % 19
  const b = Math.floor(jaar / 100)
  const c = jaar % 100
  const d = Math.floor(b / 4)
  const e = b % 4
  const f = Math.floor((b + 8) / 25)
  const g = Math.floor((b - f + 1) / 3)
  const h = (19 * a + b - d - g + 15) % 30
  const i = Math.floor(c / 4)
  const k = c % 4
  const l = (32 + 2 * e + 2 * i - h - k) % 7
  const m = Math.floor((a + 11 * h + 22 * l) / 451)
  const maand = Math.floor((h + l - 7 * m + 114) / 31)
  const dag = ((h + l - 7 * m + 114) % 31) + 1
  return iso(jaar, maand, dag)
}

function plus(datum: string, n: number): string {
  const d = new Date(`${datum}T12:00:00Z`)
  d.setUTCDate(d.getUTCDate() + n)
  return d.toISOString().slice(0, 10)
}

export function feestdagen(jaar: number): Feestdag[] {
  const p = pasen(jaar)
  const koning = new Date(Date.UTC(jaar, 3, 27)).getUTCDay() === 0 ? iso(jaar, 4, 26) : iso(jaar, 4, 27)
  return [
    { datum: iso(jaar, 1, 1), naam: 'Nieuwjaarsdag' },
    { datum: plus(p, -2), naam: 'Goede Vrijdag' },
    { datum: p, naam: 'Eerste Paasdag' },
    { datum: plus(p, 1), naam: 'Tweede Paasdag' },
    { datum: koning, naam: 'Koningsdag' },
    { datum: iso(jaar, 5, 5), naam: 'Bevrijdingsdag' },
    { datum: plus(p, 39), naam: 'Hemelvaartsdag' },
    { datum: plus(p, 49), naam: 'Eerste Pinksterdag' },
    { datum: plus(p, 50), naam: 'Tweede Pinksterdag' },
    { datum: iso(jaar, 12, 24), naam: 'Kerstavond' },
    { datum: iso(jaar, 12, 25), naam: 'Eerste Kerstdag' },
    { datum: iso(jaar, 12, 26), naam: 'Tweede Kerstdag' },
    { datum: iso(jaar, 12, 31), naam: 'Oudejaarsdag' },
  ].sort((x, y) => x.datum.localeCompare(y.datum))
}

const cacheJaar = new Map<number, Map<string, string>>()

/** De naam van de feestdag op deze datum, of null. */
export function feestdagOp(datum: string): string | null {
  const jaar = Number(datum.slice(0, 4))
  if (!Number.isInteger(jaar)) return null
  let m = cacheJaar.get(jaar)
  if (!m) {
    m = new Map(feestdagen(jaar).map((f) => [f.datum, f.naam]))
    cacheJaar.set(jaar, m)
  }
  return m.get(datum) ?? null
}

/** De eerstvolgende feestdagen vanaf vandaag (ook over de jaargrens). */
export function komendeFeestdagen(vandaag: string, n: number): Feestdag[] {
  const jaar = Number(vandaag.slice(0, 4))
  return [...feestdagen(jaar), ...feestdagen(jaar + 1)].filter((f) => f.datum >= vandaag).slice(0, n)
}
